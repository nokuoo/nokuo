import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const testDir = dirname(fileURLToPath(import.meta.url))
const workflowPath = resolve(testDir, '../../../.github/workflows/release.yml')

describe('release workflow', () => {
  it('uploads the full set of desktop installers for GitHub releases', async () => {
    const workflow = await readFile(workflowPath, 'utf8')

    expect(workflow).toContain('src-tauri/target/release/bundle/**/*.dmg')
    expect(workflow).toContain('src-tauri/target/release/bundle/**/*.deb')
    expect(workflow).toContain('src-tauri/target/release/bundle/**/*.rpm')
    expect(workflow).toContain('src-tauri/target/release/bundle/**/*.msi')
    expect(workflow).toContain('release-artifacts/**/*.dmg')
    expect(workflow).toContain('release-artifacts/**/*.deb')
    expect(workflow).toContain('release-artifacts/**/*.rpm')
    expect(workflow).toContain('release-artifacts/**/*.msi')
  })

  it('publishes the same release assets to the public GitHub repository', async () => {
    const workflow = await readFile(workflowPath, 'utf8')

    expect(workflow).toContain('VITE_ANALYTICS_BASE_URL: https://api.nokuo.xyz')
    expect(workflow).toContain('repository: nokuoo/nokuo')
    expect(workflow).toContain('token: ${{ secrets.NOKUO_PUBLIC_REPO_TOKEN }}')
    expect(workflow).toContain('target_commitish: main')
    expect(workflow).toContain('name: Publish Public GitHub Release')
  })

  it('publishes updater metadata to the analytics worker after R2 sync', async () => {
    const workflow = await readFile(workflowPath, 'utf8')

    expect(workflow).toContain('name: Publish updater metadata to Worker')
    expect(workflow).toContain('NOKUO_ANALYTICS_ADMIN_TOKEN: ${{ secrets.NOKUO_ANALYTICS_ADMIN_TOKEN }}')
    expect(workflow).toContain('node scripts/publish-worker-release-metadata.mjs --source release-artifacts --version "${NOKUO_RELEASE_VERSION}"')
  })

  it('keeps the worker metadata publisher in the desktop release scripts', async () => {
    const scriptPath = resolve(testDir, '../../../scripts/publish-worker-release-metadata.mjs')
    const script = await readFile(scriptPath, 'utf8')

    expect(script).toContain('/admin/releases')
    expect(script).toContain('NOKUO_ANALYTICS_API_BASE_URL')
    expect(script).toContain('NOKUO_ANALYTICS_ADMIN_TOKEN')
    expect(script).toContain('publish: true')
  })

  it('lets the updater build reuse the repo bundle targets instead of hardcoding per-platform bundles', async () => {
    const scriptPath = resolve(testDir, '../../../scripts/build-tauri-updater.mjs')
    const script = await readFile(scriptPath, 'utf8')

    expect(script).toContain('createUpdaterArtifacts: true')
    expect(script).not.toContain("darwin: 'app'")
    expect(script).not.toContain("linux: 'appimage'")
    expect(script).not.toContain("win32: 'nsis'")
    expect(script).not.toContain('Missing release bundle targets for platform')
  })
})
