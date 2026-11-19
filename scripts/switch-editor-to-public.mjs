#!/usr/bin/env node

/**
 * 把 @nokuo/editor 依赖从私有 SSH 地址切换为公开 HTTPS 地址。
 *
 * 前置条件：nokuo-editor 仓库已公开（GitHub / Gitee）。
 * 用法：
 *   node scripts/switch-editor-to-public.mjs https://github.com/nokuoo/nokuo-editor.git
 *
 * 完成后执行 pnpm install 更新 lockfile。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const rootDir = resolve(import.meta.dirname, '..')
const target = (process.argv[2] || '').trim()

if (!/^https:\/\/[^\s]+\.git$/.test(target)) {
  console.error('Usage: node scripts/switch-editor-to-public.mjs <https git url ending in .git>')
  console.error('Example: node scripts/switch-editor-to-public.mjs https://github.com/nokuoo/nokuo-editor.git')
  process.exit(1)
}

const packagePath = resolve(rootDir, 'package.json')
const pkg = JSON.parse(readFileSync(packagePath, 'utf8'))
const current = pkg.dependencies?.['@nokuo/editor']

if (!current) {
  console.error('package.json 中没有 @nokuo/editor 依赖，无需切换。')
  process.exit(1)
}

// 保留当前锁定的 commit，避免切换源时意外升级编辑器。
const commit = current.match(/#([0-9a-f]{40})/)?.[1]
const next = commit ? `git+${target}#${commit}&path:/packages/editor` : `git+${target}&path:/packages/editor`

pkg.dependencies['@nokuo/editor'] = next
writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`)

console.log(`@nokuo/editor -> ${next}`)
console.log('下一步：pnpm install 更新 pnpm-lock.yaml，并删除 CI 中的 setup-editor-ssh 步骤。')
