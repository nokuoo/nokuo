#!/usr/bin/env node

import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import process from 'node:process'
import { loadReleaseEnv } from './lib/load-release-env.mjs'
import { findMismatchedReleaseArtifacts } from './lib/release-artifact-version.mjs'

// 功能说明：
// 1. 扫描 release-artifacts 或指定 source 目录，找出带 .sig 的 updater 安装包。
// 2. 计算 checksum、文件大小和下载地址，按平台/架构生成 Worker releases payload。
// 3. 调用 Analytics Worker 的 /admin/releases，把新版本写入 D1，供桌面端检查更新。
// 本地手动发布时可把 Worker admin token 写到 .env.release.local；GitHub Actions 仍使用 Secrets。
const rootDir = path.resolve(import.meta.dirname, '..')

// 本地发布时自动读取 Worker 管理 token 和下载域名；
// 已存在的系统环境变量或 GitHub Secrets 不会被覆盖。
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

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex')

const RELEASE_APPS = new Set(['nokuo', 'devstackpro'])
const APP_LABELS = { nokuo: 'Nokuo', devstackpro: 'DevStack Pro' }

const normalizeUrl = (value, fallback) => (value || fallback).trim().replace(/\/+$/, '')

const buildDownloadUrl = ({ downloadBaseUrl, app, platform, arch, version, channel }) => {
  // downloadBaseUrl 可能是 .../download；多应用下载路由位于站点根路径 /apps/{app}/download/。
  const url = new URL(downloadBaseUrl)
  url.pathname = `/apps/${app}/download/${platform}`
  url.search = ''
  url.searchParams.set('version', version)
  url.searchParams.set('arch', arch)
  url.searchParams.set('source', 'updater')
  if (channel !== 'stable') url.searchParams.set('channel', channel)
  return url.toString()
}

const buildFallbackUrl = ({ fallbackBaseUrl, gitHubRepo, tagPrefix, version, artifactName }) => {
  if (gitHubRepo) {
    return `https://github.com/${gitHubRepo}/releases/download/${tagPrefix}${version}/${encodeURIComponent(artifactName)}`
  }
  if (fallbackBaseUrl) {
    return `${fallbackBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(artifactName)}`
  }
  return null
}

const inferPlatform = (relativePath) => {
  const value = relativePath.toLowerCase()
  if (value.includes('windows') || value.includes('win32') || value.endsWith('.exe') || value.endsWith('.msi')) return 'windows'
  if (value.includes('macos') || value.includes('darwin') || value.endsWith('.dmg') || value.endsWith('.app.tar.gz')) return 'darwin'
  if (value.includes('linux') || value.includes('ubuntu') || value.endsWith('.appimage') || value.endsWith('.deb') || value.endsWith('.rpm')) return 'linux'
  return ''
}

const inferArch = (relativePath) => {
  const value = relativePath.toLowerCase()
  if (value.includes('aarch64') || value.includes('arm64') || value.includes('macos-14')) return 'aarch64'
  if (value.includes('x86_64') || value.includes('x64') || value.includes('amd64') || value.includes('macos-15-intel')) return 'x86_64'
  return 'x86_64'
}

const artifactScore = (relativePath) => {
  const value = relativePath.toLowerCase()
  if (value.endsWith('.app.tar.gz')) return 100
  if (value.endsWith('.appimage')) return 90
  if (value.endsWith('.exe')) return 80
  if (value.endsWith('.msi')) return 70
  if (value.endsWith('.dmg')) return 60
  if (value.endsWith('.deb')) return 50
  if (value.endsWith('.rpm')) return 40
  return 0
}

const buildPayloads = async ({
  sourceDir,
  app,
  version,
  prefix,
  downloadBaseUrl,
  fallbackBaseUrl,
  gitHubRepo,
  tagPrefix,
  channel,
  notes,
}) => {
  const files = await walkFiles(sourceDir)
  const relativeFiles = new Set(files.map((file) => path.relative(sourceDir, file).split(path.sep).join('/')))
  const mismatchedFiles = findMismatchedReleaseArtifacts([...relativeFiles], version)
  if (mismatchedFiles.length > 0) {
    throw new Error([
      `Release source contains artifacts from another version; refusing to publish metadata for ${version}:`,
      ...mismatchedFiles.map((file) => `- ${file}`),
    ].join('\n'))
  }
  const candidates = []

  for (const absolutePath of files) {
    const relativePath = path.relative(sourceDir, absolutePath).split(path.sep).join('/')
    if (relativePath.endsWith('.sig')) continue

    const score = artifactScore(relativePath)
    if (score <= 0) continue

    const signaturePath = `${relativePath}.sig`
    if (!relativeFiles.has(signaturePath)) continue

    const platform = inferPlatform(relativePath)
    const arch = inferArch(relativePath)
    if (!platform || !arch) continue

    const body = await readFile(absolutePath)
    const signature = (await readFile(path.join(sourceDir, signaturePath), 'utf8')).trim()
    const fileStat = await stat(absolutePath)
    const objectKey = `${prefix}/${relativePath}`.replace(/\/+/g, '/')

    candidates.push({
      score,
      key: `${platform}:${arch}`,
      payload: {
        app,
        version,
        platform,
        arch,
        channel,
        artifactName: path.basename(relativePath),
        objectKey,
        downloadUrl: buildDownloadUrl({ downloadBaseUrl, app, platform, arch, version, channel }),
        fallbackUrl: buildFallbackUrl({
          fallbackBaseUrl,
          gitHubRepo,
          tagPrefix,
          version,
          artifactName: path.basename(relativePath),
        }),
        signature,
        checksum: sha256(body),
        fileSizeBytes: fileStat.size,
        notes,
        publish: true,
      },
    })
  }

  const selected = new Map()
  for (const candidate of candidates) {
    const existing = selected.get(candidate.key)
    if (!existing || candidate.score > existing.score) selected.set(candidate.key, candidate)
  }

  return [...selected.values()].map((candidate) => candidate.payload)
}

const publishPayload = async ({ apiBaseUrl, adminToken, payload }) => {
  const response = await fetch(`${apiBaseUrl}/admin/releases`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${adminToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (response.ok) return

  const body = await response.text().catch(() => '')
  throw new Error(`Worker release publish failed for ${payload.platform}/${payload.arch}: ${response.status} ${body}`)
}

const main = async () => {
  const args = parseArgs(process.argv.slice(2))
  const sourceDir = path.resolve(args.source || 'release-artifacts')
  const version = (args.version || process.env.NOKUO_RELEASE_VERSION || '').trim().replace(/^v/i, '')
  const app = (args.app || process.env.APP_ID || 'nokuo').trim()
  const prefix = (process.env.NOKUO_R2_PREFIX || `apps/${app}/releases/v${version}`).trim().replace(/^\/+|\/+$/g, '')
  const apiBaseUrl = normalizeUrl(process.env.NOKUO_ANALYTICS_API_BASE_URL, 'https://api.nokuo.xyz')
  const downloadBaseUrl = normalizeUrl(process.env.NOKUO_DOWNLOAD_BASE_URL, `${apiBaseUrl}/download`)
  const adminToken = (process.env.NOKUO_ANALYTICS_ADMIN_TOKEN || '').trim()
  const channel = (process.env.NOKUO_RELEASE_CHANNEL || 'stable').trim()
  const notes = (process.env.RELEASE_NOTES || process.env.NOKUO_RELEASE_NOTES || `${APP_LABELS[app] || app} ${version}`).trim()
  const fallbackBaseUrl = (process.env.RELEASE_FALLBACK_BASE_URL || '').trim()
  const gitHubRepo = (process.env.RELEASE_GITHUB_REPO || '').trim()
  const tagPrefix = (process.env.RELEASE_GITHUB_TAG_PREFIX || 'v').trim()

  if (!version) throw new Error('Missing version. Pass --version or set NOKUO_RELEASE_VERSION.')
  if (!RELEASE_APPS.has(app)) throw new Error(`Unknown app: ${app}. Expected one of ${[...RELEASE_APPS].join(', ')}.`)
  if (!adminToken) throw new Error('Missing NOKUO_ANALYTICS_ADMIN_TOKEN.')
  if (!prefix) throw new Error('Missing R2 object prefix.')

  const payloads = await buildPayloads({
    sourceDir,
    app,
    version,
    prefix,
    downloadBaseUrl,
    fallbackBaseUrl,
    gitHubRepo,
    tagPrefix,
    channel,
    notes,
  })
  if (payloads.length === 0) throw new Error(`No signed updater artifacts found in ${sourceDir}.`)

  for (const payload of payloads) {
    await publishPayload({ apiBaseUrl, adminToken, payload })
    console.log(`Published ${app} updater metadata for ${payload.platform}/${payload.arch} -> ${payload.objectKey}`)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error)
  process.exit(1)
})
