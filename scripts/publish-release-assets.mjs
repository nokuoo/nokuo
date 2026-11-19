#!/usr/bin/env node

import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import process from 'node:process'
import { DeleteObjectsCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { loadReleaseEnv } from './lib/load-release-env.mjs'
import { findMismatchedReleaseArtifacts, releaseFilePattern } from './lib/release-artifact-version.mjs'

// 功能说明：
// 1. 扫描 release-artifacts 或指定 source 目录里的安装包、签名文件等发布产物。
// 2. 上传到 Cloudflare R2 的 releases/v<version>/ 前缀下，并写入 SHA256SUMS.txt。
// 3. 删除同版本前缀下已经不存在的旧文件，避免客户端下载到过期文件。
// 本地手动发布时可把 R2 密钥写到 .env.release.local；GitHub Actions 仍使用 Secrets。
const rootDir = path.resolve(import.meta.dirname, '..')

// 本地发布时自动读取 R2 密钥等变量；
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

const inferPlatform = (value) => {
  const lower = value.toLowerCase()
  if (lower.includes('windows') || lower.endsWith('.exe') || lower.endsWith('.msi')) return 'windows'
  if (lower.includes('linux') || lower.endsWith('.appimage') || lower.endsWith('.deb') || lower.endsWith('.rpm')) return 'linux'
  if (lower.includes('macos') || lower.includes('darwin') || lower.endsWith('.dmg') || lower.endsWith('.app.tar.gz')) return 'darwin'
  return null
}

const inferArch = (value) => {
  const lower = value.toLowerCase()
  if (lower.includes('aarch64') || lower.includes('arm64') || lower.includes('macos-14')) return 'aarch64'
  if (lower.includes('x86_64') || lower.includes('x64') || lower.includes('amd64') || lower.includes('macos-15-intel')) return 'x86_64'
  return null
}

const inferContentType = (filePath) => {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.json') return 'application/json; charset=utf-8'
  if (ext === '.txt' || ext === '.sig' || ext === '.md') return 'text/plain; charset=utf-8'
  if (ext === '.yml' || ext === '.yaml') return 'text/yaml; charset=utf-8'
  return 'application/octet-stream'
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

const toSha256 = (value) => crypto.createHash('sha256').update(value).digest('hex')

const listObjectKeys = async (client, bucket, prefix) => {
  const keys = []
  let continuationToken
  do {
    const result = await client.send(new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: `${prefix}/`,
      ContinuationToken: continuationToken,
    }))
    for (const object of result.Contents || []) {
      if (object.Key) keys.push(object.Key)
    }
    continuationToken = result.NextContinuationToken
  } while (continuationToken)
  return keys
}

const listDirectChildObjectKeys = async (client, bucket, prefix) => {
  const keys = await listObjectKeys(client, bucket, prefix)
  const rootPrefix = `${prefix}/`
  return keys.filter((key) => {
    if (!key.startsWith(rootPrefix)) return false
    const remainder = key.slice(rootPrefix.length)
    return !remainder.includes('/')
  })
}

const getCleanupScope = (relativePath) => {
  return relativePath.includes('/') ? relativePath.split('/')[0] : ''
}

const deleteObjectKeys = async (client, bucket, keys) => {
  for (let index = 0; index < keys.length; index += 1000) {
    const chunk = keys.slice(index, index + 1000)
    await client.send(new DeleteObjectsCommand({
      Bucket: bucket,
      Delete: {
        Objects: chunk.map((Key) => ({ Key })),
        Quiet: true,
      },
    }))
  }
}

const RELEASE_APPS = new Set(['nokuo', 'devstackpro'])

const main = async () => {
  const args = parseArgs(process.argv.slice(2))
  const sourceDir = path.resolve(args.source || 'release-artifacts')
  const version = (args.version || process.env.NOKUO_RELEASE_VERSION || '').trim().replace(/^v/i, '')
  const app = (args.app || process.env.APP_ID || 'nokuo').trim()
  const bucket = (process.env.NOKUO_R2_BUCKET || '').trim()
  const accountId = (process.env.NOKUO_R2_ACCOUNT_ID || '').trim()
  const accessKeyId = (process.env.NOKUO_R2_ACCESS_KEY_ID || '').trim()
  const secretAccessKey = (process.env.NOKUO_R2_SECRET_ACCESS_KEY || '').trim()
  const prefix = (process.env.NOKUO_R2_PREFIX || `apps/${app}/releases/v${version}`).trim().replace(/^\/+|\/+$/g, '')

  if (!version) throw new Error('Missing version. Pass --version or set NOKUO_RELEASE_VERSION.')
  if (!RELEASE_APPS.has(app)) throw new Error(`Unknown app: ${app}. Expected one of ${[...RELEASE_APPS].join(', ')}.`)
  if (!bucket || !accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('Missing R2 credentials. Set NOKUO_R2_BUCKET, NOKUO_R2_ACCOUNT_ID, NOKUO_R2_ACCESS_KEY_ID, and NOKUO_R2_SECRET_ACCESS_KEY.')
  }

  const files = (await walkFiles(sourceDir))
    .filter((absolutePath) => {
      const relativePath = path.relative(sourceDir, absolutePath).split(path.sep).join('/')
      return releaseFilePattern.test(relativePath)
    })
    .sort()
  if (files.length === 0) throw new Error(`No release files found in ${sourceDir}`)

  const relativeFiles = files.map((absolutePath) => path.relative(sourceDir, absolutePath).split(path.sep).join('/'))
  const mismatchedFiles = findMismatchedReleaseArtifacts(relativeFiles, version)
  if (mismatchedFiles.length > 0) {
    throw new Error([
      `Release source contains artifacts from another version; refusing to upload ${version}:`,
      ...mismatchedFiles.map((file) => `- ${file}`),
    ].join('\n'))
  }

  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    forcePathStyle: true,
  })

  const manifestLines = []
  const uploadedKeys = new Set()
  const cleanupScopes = new Set()
  const expectedSizes = new Map()
  const expectedChecksums = new Map()
  const assets = []

  for (const absolutePath of files) {
    const relativePath = path.relative(sourceDir, absolutePath).split(path.sep).join('/')
    const body = await readFile(absolutePath)
    const checksum = toSha256(body)
    manifestLines.push(`${checksum}  ${relativePath}`)
    assets.push({
      filename: path.basename(relativePath),
      relativePath,
      sha256: checksum,
      size: body.length,
      platform: inferPlatform(relativePath),
      arch: inferArch(relativePath),
    })

    const key = `${prefix}/${relativePath}`.replace(/\/+/g, '/')
    uploadedKeys.add(key)
    cleanupScopes.add(getCleanupScope(relativePath))
    expectedSizes.set(key, body.length)
    expectedChecksums.set(key, checksum)

    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: inferContentType(absolutePath),
      Metadata: {
        sha256: checksum,
      },
    }))
  }

  const releaseFile = path.join(sourceDir, 'release.json')
  const releaseBody = Buffer.from(`${JSON.stringify({
    app,
    version,
    channel: (process.env.RELEASE_CHANNEL || process.env.NOKUO_RELEASE_CHANNEL || 'stable').trim(),
    published_at: new Date().toISOString(),
    notes: process.env.RELEASE_NOTES || process.env.NOKUO_RELEASE_NOTES || '',
    assets,
  }, null, 2)}\n`)
  await writeFile(releaseFile, releaseBody)
  const releaseChecksum = toSha256(releaseBody)
  manifestLines.push(`${releaseChecksum}  release.json`)
  const releaseKey = `${prefix}/release.json`
  uploadedKeys.add(releaseKey)
  expectedSizes.set(releaseKey, releaseBody.length)
  expectedChecksums.set(releaseKey, releaseChecksum)

  await client.send(new PutObjectCommand({
    Bucket: bucket,
    Key: releaseKey,
    Body: releaseBody,
    ContentType: 'application/json; charset=utf-8',
    Metadata: { sha256: releaseChecksum },
  }))

  const shaFile = path.join(sourceDir, 'SHA256SUMS.txt')
  await writeFile(shaFile, `${manifestLines.join('\n')}\n`)
  const shaBody = await readFile(shaFile)

  const shaKey = `${prefix}/SHA256SUMS.txt`
  uploadedKeys.add(shaKey)
  expectedSizes.set(shaKey, shaBody.length)

  await client.send(new PutObjectCommand({
    Bucket: bucket,
    Key: shaKey,
    Body: shaBody,
    ContentType: 'text/plain; charset=utf-8',
  }))

  // 上传后回读校验：文件必须存在、大小一致，带 sha256 metadata 的还要一致。
  for (const [key, expectedSize] of expectedSizes) {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
    if (Number(head.ContentLength) !== expectedSize) {
      throw new Error(`Upload verification failed for ${key}: expected ${expectedSize} bytes, got ${head.ContentLength}`)
    }
    const remoteChecksum = head.Metadata?.sha256
    const expectedChecksum = expectedChecksums.get(key)
    if (remoteChecksum && expectedChecksum && remoteChecksum !== expectedChecksum) {
      throw new Error(`Upload verification failed for ${key}: checksum mismatch`)
    }
  }

  const staleKeys = []
  for (const scope of cleanupScopes) {
    const scopePrefix = scope ? `${prefix}/${scope}` : prefix
    const keys = scope
      ? await listObjectKeys(client, bucket, scopePrefix)
      : await listDirectChildObjectKeys(client, bucket, prefix)
    staleKeys.push(...keys.filter((key) => !uploadedKeys.has(key)))
  }

  if (staleKeys.length > 0) {
    await deleteObjectKeys(client, bucket, staleKeys)
    console.log(`Deleted ${staleKeys.length} stale file(s) from s3://${bucket}/${prefix}`)
  }

  console.log(`Uploaded and verified ${files.length + 2} file(s) for ${app} to s3://${bucket}/${prefix}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error)
  process.exit(1)
})
