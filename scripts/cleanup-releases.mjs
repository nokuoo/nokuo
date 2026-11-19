#!/usr/bin/env node

import process from 'node:process'
import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3'
import { loadReleaseEnv } from './lib/load-release-env.mjs'

// 清理 R2 中的历史版本目录，保留最近 N 个版本。
// 默认只打印计划；确认后加 --apply 才会真正删除。
// 可选：通过 Worker admin API 保护 isLatest 版本，避免误删当前发布版本。
const rootDir = process.cwd()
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

const normalizeUrl = (value, fallback = '') => (value || fallback).trim().replace(/\/+$/, '')
const text = (value) => (typeof value === 'string' ? value.trim() : '')

const compareVersions = (left, right) => {
  const parse = (value) => value.split(/[.-]/).map((part) => Number(part) || 0)
  const a = parse(left)
  const b = parse(right)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const diff = (a[index] || 0) - (b[index] || 0)
    if (diff !== 0) return diff
  }
  return 0
}

const listKeys = async (client, bucket, prefix) => {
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

const deleteKeys = async (client, bucket, keys) => {
  for (let index = 0; index < keys.length; index += 1000) {
    const chunk = keys.slice(index, index + 1000)
    await client.send(new DeleteObjectsCommand({
      Bucket: bucket,
      Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true },
    }))
  }
}

const protectedVersions = async ({ app, apiBaseUrl, token }) => {
  if (!token || !apiBaseUrl) return new Set()
  const response = await fetch(`${apiBaseUrl}/admin/releases?app=${encodeURIComponent(app)}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  if (!response.ok) {
    throw new Error(`无法读取发布元数据（${response.status}），为避免误删已中止`)
  }
  const body = await response.json()
  const protectedSet = new Set()
  for (const release of body.releases || []) {
    if (release.isLatest) protectedSet.add(text(release.version))
  }
  return protectedSet
}

const main = async () => {
  const args = parseArgs(process.argv.slice(2))
  const app = text(args.app || process.env.APP_ID) || 'nokuo'
  const keep = Math.max(1, Number(args.keep || process.env.RELEASE_KEEP_VERSIONS || 5))
  const apply = args.apply === 'true'
  const dryRun = args['dry-run'] === 'true' || !apply
  const bucket = text(process.env.RELEASE_R2_BUCKET || process.env.NOKUO_R2_BUCKET)
  const accountId = text(process.env.RELEASE_R2_ACCOUNT_ID || process.env.NOKUO_R2_ACCOUNT_ID)
  const accessKeyId = text(process.env.RELEASE_R2_ACCESS_KEY_ID || process.env.NOKUO_R2_ACCESS_KEY_ID)
  const secretAccessKey = text(process.env.RELEASE_R2_SECRET_ACCESS_KEY || process.env.NOKUO_R2_SECRET_ACCESS_KEY)
  const prefix = text(process.env.RELEASE_R2_PREFIX) || `apps/${app}/releases`
  const apiBaseUrl = normalizeUrl(process.env.RELEASE_API_BASE_URL || process.env.NOKUO_ANALYTICS_API_BASE_URL)
  const adminToken = text(process.env.RELEASE_ADMIN_TOKEN || process.env.NOKUO_ANALYTICS_ADMIN_TOKEN)

  if (!bucket || !accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('Missing R2 credentials. Set RELEASE_R2_* or NOKUO_R2_* variables.')
  }

  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
  })

  const allKeys = await listKeys(client, bucket, prefix)
  const versionKeys = new Map()
  for (const key of allKeys) {
    const match = key.match(/\/v([^/]+)\//)
    if (!match) continue
    const version = match[1]
    if (!versionKeys.has(version)) versionKeys.set(version, [])
    versionKeys.get(version).push(key)
  }

  const versions = [...versionKeys.keys()].sort((a, b) => compareVersions(b, a))
  const keepSet = new Set(versions.slice(0, keep))
  const manualProtected = text(process.env.RELEASE_PROTECT_VERSIONS)
    .split(',')
    .map((item) => item.trim().replace(/^v/i, ''))
    .filter(Boolean)
  for (const version of manualProtected) keepSet.add(version)

  let latestProtected = new Set()
  if (adminToken && apiBaseUrl) {
    latestProtected = await protectedVersions({ app, apiBaseUrl, token: adminToken })
    for (const version of latestProtected) keepSet.add(version)
  }

  const removeVersions = versions.filter((version) => !keepSet.has(version))
  const removeKeys = removeVersions.flatMap((version) => versionKeys.get(version) || [])

  console.log(`App: ${app}`)
  console.log(`Versions on R2: ${versions.map((version) => `v${version}`).join(', ') || '(none)'}`)
  console.log(`Keep: ${[...keepSet].map((version) => `v${version}`).join(', ') || '(none)'}`)
  console.log(`${dryRun ? 'Would delete' : 'Deleting'} ${removeVersions.length} version(s), ${removeKeys.length} object(s):`)
  for (const version of removeVersions) {
    console.log(`- v${version} (${(versionKeys.get(version) || []).length} files)`)
  }

  if (!dryRun && removeKeys.length > 0) {
    await deleteKeys(client, bucket, removeKeys)
    console.log(`Deleted ${removeKeys.length} object(s) from s3://${bucket}/${prefix}`)
  }
  if (dryRun) console.log('Dry run only. Re-run with --apply to delete.')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error)
  process.exit(1)
})
