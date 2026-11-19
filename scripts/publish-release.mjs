#!/usr/bin/env node

import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { loadReleaseEnv } from './lib/load-release-env.mjs'
import { hasReleaseArtifactVersion, releaseFilePattern } from './lib/release-artifact-version.mjs'

// 功能说明：
// 1. 自动收集本机 src-tauri/target/release/bundle 下的安装包和 .sig 到 release-artifacts。
// 2. 编排完整的手动发布：先上传 release 产物到 R2，再写入 Worker/D1 更新数据。
// 3. 底层仍保留两个独立脚本，便于失败后只重跑上传或 metadata 写入其中一步。
// 4. GitHub Actions 不使用这个自动收集步骤，仍由 download-artifact 准备 release-artifacts。
const rootDir = path.resolve(import.meta.dirname, '..')
const defaultBundleDir = path.join(rootDir, 'src-tauri', 'target', 'release', 'bundle')

// 本地发布时自动读取 .env.release.local / .env.release；
// 已存在的系统环境变量或 GitHub Secrets 保持最高优先级。
loadReleaseEnv(rootDir)

const parseArgs = (argv) => {
  const result = {}
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]
    if (!token.startsWith('--')) continue
    const [key, inlineValue] = token.slice(2).split('=', 2)
    if (inlineValue !== undefined) {
      result[key] = inlineValue
      continue
    }
    const next = argv[index + 1]
    if (next && !next.startsWith('--')) {
      result[key] = next
      index += 1
      continue
    }
    result[key] = 'true'
  }
  return result
}

const walkFiles = async (rootDir, currentDir = rootDir) => {
  const entries = await readdir(currentDir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const absolutePath = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      files.push(...await walkFiles(rootDir, absolutePath))
      continue
    }
    if (entry.isFile()) files.push(absolutePath)
  }
  return files
}

const inferPlatformDir = (relativePath) => {
  const value = relativePath.toLowerCase()
  if (value.includes('windows') || value.includes('nsis') || value.includes('msi') || value.endsWith('.exe') || value.endsWith('.msi')) return 'windows'
  if (value.includes('macos') || value.includes('darwin') || value.endsWith('.dmg') || value.endsWith('.app.tar.gz') || value.endsWith('.app.tar.gz.sig')) {
    if (value.includes('aarch64') || value.includes('arm64')) return 'macos-aarch64'
    if (value.includes('x86_64') || value.includes('x64')) return 'macos-x86_64'
    return 'macos'
  }
  if (value.includes('linux') || value.includes('appimage') || value.includes('deb') || value.includes('rpm') || value.endsWith('.appimage') || value.endsWith('.deb') || value.endsWith('.rpm')) return 'linux'
  return 'unknown'
}

const collectReleaseArtifacts = async ({ source, bundleDir, clean, version }) => {
  const sourceDir = path.resolve(rootDir, source)
  const absoluteBundleDir = path.resolve(rootDir, bundleDir)

  if (!existsSync(absoluteBundleDir)) {
    throw new Error(`Bundle directory not found: ${absoluteBundleDir}`)
  }

  if (clean && existsSync(sourceDir)) rmSync(sourceDir, { recursive: true, force: true })
  mkdirSync(sourceDir, { recursive: true })

  const files = (await walkFiles(absoluteBundleDir)).sort()
  const releaseFiles = files.filter((absolutePath) => {
    const relativePath = path.relative(absoluteBundleDir, absolutePath).split(path.sep).join('/')
    return releaseFilePattern.test(relativePath)
  })
  const matchingFiles = releaseFiles.filter((absolutePath) => {
    const relativePath = path.relative(absoluteBundleDir, absolutePath).split(path.sep).join('/')
    return hasReleaseArtifactVersion(relativePath, version)
  })

  if (matchingFiles.length === 0) {
    throw new Error(`No release artifacts for version ${version} found in ${absoluteBundleDir}`)
  }

  const skippedFiles = releaseFiles.length - matchingFiles.length
  if (skippedFiles > 0) {
    console.warn(`Skipped ${skippedFiles} stale release artifact file(s) while collecting version ${version}`)
  }

  let copied = 0
  for (const absolutePath of matchingFiles) {
    const relativePath = path.relative(absoluteBundleDir, absolutePath).split(path.sep).join('/')
    if (!releaseFilePattern.test(relativePath)) continue

    const platformDir = inferPlatformDir(relativePath)
    const targetDir = path.join(sourceDir, platformDir)
    mkdirSync(targetDir, { recursive: true })

    const targetPath = path.join(targetDir, path.basename(absolutePath))
    copyFileSync(absolutePath, targetPath)
    copied += 1
  }

  if (copied === 0) throw new Error(`No release artifacts found in ${absoluteBundleDir}`)
  console.log(`Collected ${copied} release artifact file(s) into ${sourceDir}`)
}

const runStep = (label, scriptPath, args) => {
  console.log(`\n== ${label} ==`)
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: rootDir,
    env: process.env,
    stdio: 'inherit',
  })

  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status ?? 1}`)
  }
}

const main = async () => {
  const args = parseArgs(process.argv.slice(2))
  const source = args.source || 'release-artifacts'
  const version = (args.version || process.env.NOKUO_RELEASE_VERSION || '').trim().replace(/^v/i, '')
  const app = (args.app || process.env.APP_ID || 'nokuo').trim()
  const bundleDir = args['bundle-dir'] || defaultBundleDir
  const shouldCollect = args.collect !== 'false' && args['no-collect'] !== 'true'
  const shouldClean = args.clean !== 'false'
  const collectOnly = args['collect-only'] === 'true'

  if (!version) throw new Error('Missing version. Pass --version or set NOKUO_RELEASE_VERSION.')

  if (shouldCollect) {
    await collectReleaseArtifacts({ source, bundleDir, clean: shouldClean, version })
  }

  if (collectOnly) return

  const commonArgs = ['--source', source, '--version', version, '--app', app]
  runStep('Upload release assets to R2', path.join('scripts', 'publish-release-assets.mjs'), commonArgs)
  runStep('Publish updater metadata to Worker', path.join('scripts', 'publish-worker-release-metadata.mjs'), commonArgs)
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Error ? error.stack || error.message : error)
  process.exit(1)
}
