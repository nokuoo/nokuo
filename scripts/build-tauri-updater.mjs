import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { loadReleaseEnv } from './lib/load-release-env.mjs'

// 功能说明：
// 1. 读取正式发布需要的 updater 公钥、检查更新 endpoint 和 Tauri 签名私钥。
// 2. 临时生成一份带 updater 配置的 tauri config，不污染 src-tauri/tauri.conf.json。
// 3. 调用 `pnpm tauri build` 生成带 .sig 的正式更新包。
// 本地手动发布时可直接把变量写到 .env.release.local；GitHub Actions 仍使用 Secrets。
const rootDir = resolve(import.meta.dirname, '..')
const tauriConfigPath = resolve(rootDir, 'src-tauri', 'tauri.conf.json')

// 本地发布时自动读取 .env.release.local / .env.release；
// GitHub Actions 中已有的 Secrets 不会被覆盖。
loadReleaseEnv(rootDir)

const splitEndpoints = (value) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

const assertSafeEndpoint = (endpoint) => {
  if (!endpoint.startsWith('https://')) {
    throw new Error(`Updater endpoint must use https: ${endpoint}`)
  }

  if (endpoint.includes('example.com') || endpoint.includes('localhost') || endpoint.includes('127.0.0.1')) {
    throw new Error(`Updater endpoint must not use placeholder or local domains: ${endpoint}`)
  }
}

const updaterPubkey = process.env.NOKUO_UPDATER_PUBKEY?.trim()
const updaterEndpoints = splitEndpoints(process.env.NOKUO_UPDATER_ENDPOINTS || '')
const releaseBundleTargets = process.env.NOKUO_RELEASE_BUNDLE_TARGETS?.trim()
  ? splitEndpoints(process.env.NOKUO_RELEASE_BUNDLE_TARGETS)
  : null

if (!updaterPubkey) {
  throw new Error('Missing NOKUO_UPDATER_PUBKEY. Generate it with `pnpm tauri signer generate -w <path>` and pass the public key here.')
}

if (updaterPubkey.includes('REPLACE_WITH') || updaterPubkey.includes('example')) {
  throw new Error('NOKUO_UPDATER_PUBKEY looks like a placeholder.')
}

if (updaterEndpoints.length === 0) {
  throw new Error('Missing NOKUO_UPDATER_ENDPOINTS. Provide one or more comma-separated HTTPS updater endpoints.')
}

for (const endpoint of updaterEndpoints) {
  assertSafeEndpoint(endpoint)
}

const baseConfig = JSON.parse(readFileSync(tauriConfigPath, 'utf8'))
const baseUpdaterConfig = baseConfig.plugins?.updater ?? {}
const bundleTargetsLabel = Array.isArray(baseConfig.bundle?.targets)
  ? baseConfig.bundle.targets.join(', ')
  : String(baseConfig.bundle?.targets ?? 'default')
const releaseConfig = {
  ...baseConfig,
  bundle: {
    ...baseConfig.bundle,
    ...(releaseBundleTargets ? { targets: releaseBundleTargets } : {}),
    createUpdaterArtifacts: true,
  },
  plugins: {
    ...baseConfig.plugins,
    updater: {
      ...baseUpdaterConfig,
      windows: {
        ...baseUpdaterConfig.windows,
        installMode: 'passive',
      },
      pubkey: updaterPubkey,
      endpoints: updaterEndpoints,
    },
  },
}

const tempDir = mkdtempSync(join(tmpdir(), 'nokuo-updater-config-'))
const tempConfigPath = join(tempDir, 'tauri.updater.conf.json')

try {
  writeFileSync(tempConfigPath, `${JSON.stringify(releaseConfig, null, 2)}\n`)
  console.log(
    releaseBundleTargets
      ? `Building updater bundle targets override for ${process.platform}: ${releaseBundleTargets.join(', ')}`
      : `Building updater bundle using repo targets for ${process.platform}: ${bundleTargetsLabel}`,
  )

  const result = spawnSync('pnpm', ['tauri', 'build', '--config', tempConfigPath, ...process.argv.slice(2)], {
    cwd: rootDir,
    env: {
      ...process.env,
      VITE_ENABLE_AUTO_UPDATE_CHECK: 'true',
    },
    shell: process.platform === 'win32',
    stdio: 'inherit',
  })

  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} finally {
  rmSync(tempDir, { recursive: true, force: true })
}
