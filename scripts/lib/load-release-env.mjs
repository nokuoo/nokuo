import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// 本地手动发布专用的环境变量文件。
// 读取顺序体现优先级：.env.release.local 优先，.env.release 作为团队/机器级兜底。
const releaseEnvFiles = ['.env.release.local', '.env.release']

const stripInlineComment = (value) => {
  let quote = ''
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index]
    const previous = value[index - 1]
    if ((char === '"' || char === "'") && previous !== '\\') {
      quote = quote === char ? '' : quote || char
      continue
    }
    if (char === '#' && !quote && /\s/.test(previous || ' ')) {
      return value.slice(0, index).trim()
    }
  }
  return value.trim()
}

const unquote = (value) => {
  if (value.length < 2) return value
  const first = value[0]
  const last = value[value.length - 1]
  if (first !== last || (first !== '"' && first !== "'")) return value
  const inner = value.slice(1, -1)
  if (first === "'") return inner
  return inner
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
}

const parseLine = (line) => {
  const trimmed = line.trim()
  if (!trimmed || trimmed.startsWith('#')) return null

  // 兼容 `export KEY=value` 和普通 `KEY=value` 两种写法。
  const normalized = trimmed.startsWith('export ') ? trimmed.slice(7).trimStart() : trimmed
  const equalsIndex = normalized.indexOf('=')
  if (equalsIndex <= 0) return null

  const key = normalized.slice(0, equalsIndex).trim()
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) return null

  const rawValue = stripInlineComment(normalized.slice(equalsIndex + 1))
  return [key, unquote(rawValue)]
}

export const loadReleaseEnv = (rootDir) => {
  for (const fileName of releaseEnvFiles) {
    const filePath = resolve(rootDir, fileName)
    if (!existsSync(filePath)) continue

    const content = readFileSync(filePath, 'utf8')
    for (const line of content.split(/\r?\n/)) {
      const parsed = parseLine(line)
      if (!parsed) continue

      const [key, value] = parsed
      // 不覆盖已有环境变量，确保 GitHub Actions 注入的 Secrets 优先级最高。
      if (process.env[key] === undefined) {
        process.env[key] = value
      }
    }
  }
}
