import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { host } from '@/platform/host'
import { S3Config } from '../stores/settings'
import type { S3UploadPayload } from '@/platform/host/types'
import { withRetry } from './retry'

// Per-attempt timeout for browser S3 uploads. Native host uploads
// are not bounded here — long transfers are expected and handled at the host layer.
const S3_UPLOAD_TIMEOUT_MS = 60_000

/**
 * Decide whether an S3 upload error is worth retrying.
 * Auth/config errors (401/403/404) and explicit non-retryable SDK signals fail fast.
 * Transient network/5xx errors are retried.
 */
export const isTransientS3Error = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return true

  const err = error as Record<string, any>
  const name = err.name as string | undefined
  const status = err.$metadata?.httpStatusCode ?? err.$response?.statusCode ?? err.statusCode

  // Permanent config/auth errors — retrying is pointless.
  if (status === 401 || status === 403 || status === 404) return false
  // Explicitly unretryable per AWS SDK v3 convention.
  if (name === 'SlowReadError' || err.$retryable === false) return false

  // Transient network-layer failures.
  if (name === 'TimeoutError' || name === 'NetworkingError' || name === 'ConnectionError') return true
  // 5xx are server-side and usually recoverable.
  if (typeof status === 'number' && status >= 500) return true

  // Default: retry — maxAttempts caps the cost.
  return true
}

/**
 * Run an S3 client.send call with a per-attempt timeout via AbortController.
 * The timer is always cleared, even if the underlying promise rejects.
 */
const sendWithTimeout = (
  client: S3Client,
  command: PutObjectCommand,
  timeoutMs: number,
) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  return client.send(command, { abortSignal: controller.signal })
    .finally(() => clearTimeout(timer))
}

function normalizeRegion(region?: string) {
  const value = region?.trim()
  if (!value) return 'auto'
  return value.startsWith('oss-') ? value.slice(4) : value
}

function normalizeEndpoint(endpoint: string, bucket?: string) {
  let normalized = endpoint.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//.test(normalized)) {
    normalized = `https://${normalized}`
  }

  const url = new URL(normalized)
  if (
    bucket?.trim() &&
    url.hostname.endsWith('.aliyuncs.com') &&
    url.hostname.includes('oss-') &&
    url.hostname.startsWith(`${bucket.trim()}.`)
  ) {
    url.hostname = url.hostname.slice(bucket.trim().length + 1)
  }

  return url
}

function isAliyunOssHost(hostname: string) {
  const value = hostname.toLowerCase()
  return value.endsWith('.aliyuncs.com') && value.includes('oss-')
}

function makePublicObjectUrl(endpoint: URL, bucket: string, key: string, config: S3Config) {
  if (config.publicUrl && config.publicUrl.trim()) {
    const baseUrl = config.publicUrl.trim().replace(/\/$/, '')
    return `${baseUrl}/${key}`
  }

  if (isAliyunOssHost(endpoint.hostname)) {
    const publicHost = endpoint.hostname.replace(/^s3\./, '')
    return `${endpoint.protocol}//${bucket}.${publicHost}/${key}`
  }

  const isIpOrLocal = /^(?:\d{1,3}\.){3}\d{1,3}$|^localhost$/.test(endpoint.hostname)
  if (isIpOrLocal) {
    return `${endpoint.origin}/${bucket}/${key}`
  }

  return `${endpoint.protocol}//${bucket}.${endpoint.hostname}/${key}`
}

export async function uploadToS3(file: File, config: S3Config): Promise<string> {
  if (!config.enabled) {
    throw new Error('S3 storage is not enabled')
  }

  // Use the native host API if available (avoids CORS).
  if (host.runtime.hasNativeHost) {
    // Need to convert File to ArrayBuffer or pass path if available
    // In the native renderer, File objects may expose a local path.
    const filePayload: S3UploadPayload = {
      name: file.name,
      type: file.type,
      path: (file as File & { path?: string }).path
    }

    // If path is missing (e.g. pasted image from clipboard), read as ArrayBuffer
    if (!filePayload.path) {
      const arrayBuffer = await file.arrayBuffer()
      filePayload.buffer = arrayBuffer
    }

    // Native host owns connection lifecycle (long transfers expected); no timeout here.
    return await host.s3.upload(filePayload, JSON.parse(JSON.stringify(config)))
  }

  // Browser Fallback (Subject to CORS)
  const bucket = config.bucket.trim()
  const accessKeyId = config.accessKeyId?.trim()
  const secretAccessKey = config.secretAccessKey?.trim()
  const endpoint = config.endpoint?.trim()

  if (!bucket) {
    throw new Error('Missing S3 bucket')
  }
  if (!endpoint) {
    throw new Error('Missing S3 endpoint')
  }
  if (!accessKeyId || !secretAccessKey) {
    throw new Error('Missing S3 credentials')
  }

  const endpointUrl = normalizeEndpoint(endpoint, bucket)

  const client = new S3Client({
    region: normalizeRegion(config.region),
    endpoint: endpointUrl.toString(),
    forcePathStyle: !isAliyunOssHost(endpointUrl.hostname),
    credentials: {
      accessKeyId,
      secretAccessKey,
    }
  })

  // Generate a unique key
  // Structure: uploads/YYYY/MM/DD/random-filename.ext
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const randomId = Math.random().toString(36).substring(2, 10)
  const ext = file.name.split('.').pop() || 'png'
  
  // Use configured upload path or default to 'uploads'
  let prefix = config.uploadPath || 'uploads'
  // Remove leading/trailing slashes from prefix
  prefix = prefix.replace(/^\/+|\/+$/g, '')
  
  const key = `${prefix}/${year}/${month}/${day}/${randomId}.${ext}`

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: file,
    ContentType: file.type,
    // ACL: 'public-read' // Optional, depending on bucket policy
  })

  try {
    await withRetry(
      () => sendWithTimeout(client, command, S3_UPLOAD_TIMEOUT_MS),
      { shouldRetry: (e) => isTransientS3Error(e) }
    )
  } finally {
    // Always release the HTTP2 connection pool — AWS SDK v3 clients are not GC-safe.
    client.destroy()
  }

  return makePublicObjectUrl(endpointUrl, bucket, key, config)
}
