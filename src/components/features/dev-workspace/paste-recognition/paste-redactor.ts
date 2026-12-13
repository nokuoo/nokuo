export interface RedactionOptions {
  /** 是否启用脱敏（默认 true） */
  enabled?: boolean
  /** 额外脱敏主机、IP、端口、用户名等基础设施信息 */
  redactInfrastructure?: boolean
}

export interface RedactionSummary {
  total: number
  secrets: number
  privateKeys: number
  tokens: number
  credentials: number
  infrastructure: number
}

export interface RedactionResult {
  redactedText: string
  tokens: Record<string, string>
  applied: boolean
  summary: RedactionSummary
}

type PlaceholderCategory = 'PEM_KEY' | 'JWT' | 'TOKEN' | 'KEY_ID' | 'SECRET' | 'PASS' | 'HOST' | 'IP' | 'PORT' | 'USER'

const SENSITIVE_KV_KEY_PATTERN =
  /(?:password|passwd|pwd|passphrase|secret_?key|access_?secret|api_?key|auth_?token|access_?token|refresh_?token|private_?key|client_?secret|app_?secret|master_?key|encryption_?key|signing_?key|db_?pass(?:word)?|redis_?pass(?:word)?|mysql_?pwd|root_?pass(?:word)?|credential|secret|token|密码|口令|密钥|私钥|令牌)/i

const INFRA_HOST_KEY_PATTERN = /^(?:host|hostname|server|server_host|db_host|endpoint|ip|addr|address|主机|服务器|地址)$/i
const INFRA_USER_KEY_PATTERN = /^(?:user|username|account|login|db_user|ssh_user|用户名|账号)$/i
const INFRA_PORT_KEY_PATTERN = /^(?:port|db_port|ssh_port|端口)$/i

const ALREADY_PLACEHOLDER_RE = /^__NOKUO_[A-Z0-9_]+__$/

export function redactPastedText(rawText: string, options: RedactionOptions = {}): RedactionResult {
  const enabled = options.enabled !== false
  const redactInfrastructure = Boolean(options.redactInfrastructure)

  const summary: RedactionSummary = {
    total: 0,
    secrets: 0,
    privateKeys: 0,
    tokens: 0,
    credentials: 0,
    infrastructure: 0,
  }

  if (!enabled || !rawText) {
    return {
      redactedText: rawText,
      tokens: {},
      applied: false,
      summary,
    }
  }

  const tokens: Record<string, string> = {}
  const valueToPlaceholder = new Map<string, string>()
  const counters: Record<PlaceholderCategory, number> = {
    PEM_KEY: 0,
    JWT: 0,
    TOKEN: 0,
    KEY_ID: 0,
    SECRET: 0,
    PASS: 0,
    HOST: 0,
    IP: 0,
    PORT: 0,
    USER: 0,
  }

  const bumpSummary = (category: PlaceholderCategory) => {
    summary.total += 1
    if (category === 'PEM_KEY') summary.privateKeys += 1
    else if (category === 'JWT' || category === 'TOKEN') summary.tokens += 1
    else if (category === 'PASS' || category === 'KEY_ID') summary.credentials += 1
    else if (category === 'HOST' || category === 'IP' || category === 'PORT' || category === 'USER') {
      summary.infrastructure += 1
    } else {
      summary.secrets += 1
    }
  }

  const allocate = (original: string, category: PlaceholderCategory): string => {
    if (!original || ALREADY_PLACEHOLDER_RE.test(original)) {
      return original
    }
    const existing = valueToPlaceholder.get(original)
    if (existing) {
      return existing
    }
    counters[category] += 1
    const placeholder = `__NOKUO_${category}_${counters[category]}__`
    tokens[placeholder] = original
    valueToPlaceholder.set(original, placeholder)
    bumpSummary(category)
    return placeholder
  }

  let output = rawText

  // 1. PEM 私钥 / 证书块
  output = output.replace(
    /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    (match) => allocate(match, 'PEM_KEY'),
  )
  output = output.replace(
    /-----BEGIN (?:RSA|DSA|EC|OPENSSH|PGP) [A-Z0-9 ]+-----[\s\S]*?-----END (?:RSA|DSA|EC|OPENSSH|PGP) [A-Z0-9 ]+-----/g,
    (match) => allocate(match, 'PEM_KEY'),
  )

  // 2. HTTP Authorization Bearer / Basic
  output = output.replace(
    /\b(Bearer|Basic)\s+([A-Za-z0-9\-._~+/]{6,}=*)/gi,
    (_full, scheme: string, credential: string) => {
      if (ALREADY_PLACEHOLDER_RE.test(credential)) return `${scheme} ${credential}`
      return `${scheme} ${allocate(credential, 'TOKEN')}`
    },
  )

  // 3. JWT
  output = output.replace(
    /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    (match) => allocate(match, 'JWT'),
  )

  // 4. 常见高熵密钥 / 云凭据前缀
  output = output.replace(
    /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\bLTAI[A-Za-z0-9]{12,}\b/g,
    (match) => allocate(match, 'KEY_ID'),
  )
  output = output.replace(
    /\b(?:sk-ant-[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{14,}|(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}|gh[pous]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{20,})\b/g,
    (match) => allocate(match, 'SECRET'),
  )

  // 5. URI / 连接串内嵌凭据: scheme://user:password@host
  output = output.replace(
    /([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^:@/\s]+):([^@/\s]+)@/g,
    (_full, scheme: string, user: string, pass: string) => {
      const nextUser = redactInfrastructure ? allocate(user, 'USER') : user
      const nextPass = allocate(pass, 'PASS')
      return `${scheme}${nextUser}:${nextPass}@`
    },
  )
  // 无用户名仅密码的 URI: redis://:password@host
  output = output.replace(
    /([a-zA-Z][a-zA-Z0-9+.-]*:\/\/):([^@/\s]+)@/g,
    (_full, scheme: string, pass: string) => `${scheme}:${allocate(pass, 'PASS')}@`,
  )

  // CLI 参数里的密码: redis-cli -a <pass> / mysql --password=<pass> / -p<pass>
  output = output.replace(
    /(--password[= ])([^\s'"]+|'[^']*'|"[^"]*")/gi,
    (_full, prefix: string, val: string) => {
      const clean = stripOuterQuotes(val)
      if (!clean || ALREADY_PLACEHOLDER_RE.test(clean)) return `${prefix}${val}`
      const placeholder = allocate(clean, 'PASS')
      return `${prefix}${preserveOuterQuotes(val, placeholder)}`
    },
  )
  output = output.replace(
    /(\s-a\s+)([^\s'"]+|'[^']*'|"[^"]*")/g,
    (_full, prefix: string, val: string) => {
      const clean = stripOuterQuotes(val)
      if (!clean || ALREADY_PLACEHOLDER_RE.test(clean)) return `${prefix}${val}`
      const placeholder = allocate(clean, 'PASS')
      return `${prefix}${preserveOuterQuotes(val, placeholder)}`
    },
  )

  // 6. 结构化行内 KV / JSON / YAML / ENV 敏感字段
  output = redactKeyValueLines(output, (key, rawValue) => {
    const clean = stripOuterQuotes(rawValue)
    if (!clean || ALREADY_PLACEHOLDER_RE.test(clean)) return null
    if (/^(?:null|undefined|true|false)$/i.test(clean)) return null

    if (SENSITIVE_KV_KEY_PATTERN.test(key)) {
      const category: PlaceholderCategory = /password|passwd|pwd|passphrase|密码|口令/i.test(key)
        ? 'PASS'
        : 'SECRET'
      return preserveOuterQuotes(rawValue, allocate(clean, category))
    }

    if (redactInfrastructure) {
      if (INFRA_USER_KEY_PATTERN.test(key)) {
        return preserveOuterQuotes(rawValue, allocate(clean, 'USER'))
      }
      if (INFRA_HOST_KEY_PATTERN.test(key)) {
        return preserveOuterQuotes(rawValue, allocate(clean, 'HOST'))
      }
      if (INFRA_PORT_KEY_PATTERN.test(key) && /^\d{2,5}$/.test(clean)) {
        return preserveOuterQuotes(rawValue, allocate(clean, 'PORT'))
      }
    }

    return null
  })

  // 7. 严格基础设施脱敏模式下，额外替换游离 IPv4 与 URI 内主机/端口
  if (redactInfrastructure) {
    output = output.replace(
      /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
      (match) => allocate(match, 'IP'),
    )
    output = output.replace(
      /(@|\/\/)([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})(?::(\d{2,5}))?/g,
      (_full, prefix: string, host: string, port?: string) => {
        const nextHost = allocate(host, 'HOST')
        if (!port) return `${prefix}${nextHost}`
        return `${prefix}${nextHost}:${allocate(port, 'PORT')}`
      },
    )
  }

  return {
    redactedText: output,
    tokens,
    applied: summary.total > 0,
    summary,
  }
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('`') && trimmed.endsWith('`'))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function preserveOuterQuotes(originalToken: string, replacement: string): string {
  const trimmed = originalToken.trim()
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) return `"${replacement}"`
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) return `'${replacement}'`
  if (trimmed.startsWith('`') && trimmed.endsWith('`')) return `\`${replacement}\``
  return replacement
}

/**
 * 匹配 `"key": "value"`（含单行压缩 JSON）以及行首或行内 `key: value` / `key = value` / `密码：xxx`，
 * 避免破坏 JSON 逗号或 URI 协议前缀。
 */
function redactKeyValueLines(
  input: string,
  replacer: (key: string, rawValue: string) => string | null,
): string {
  // 1. 单行/多行 JSON 属性: "key": "val" / "key": 1234
  let processed = input.replace(
    /("([A-Za-z0-9_.\-\u4e00-\u9fa5]+)"\s*:\s*)("(?:[^"\\]|\\.)*"|-?\d+)/g,
    (full, prefix: string, key: string, rawVal: string) => {
      const nextVal = replacer(key, rawVal)
      return nextVal === null ? full : `${prefix}${nextVal}`
    },
  )

  // 2. 行内 key=val / key: val / 密码：val（包含命令行或聊天文本中间出现的情况）
  processed = processed.replace(
    /(^|[\s,;])([A-Za-z0-9_.\-\u4e00-\u9fa5]+)(\s*[:=：]\s*)("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^\s,;{}[\]]+)/g,
    (full, lead: string, key: string, separator: string, rawVal: string) => {
      if (separator.trimStart().startsWith(':') && rawVal.startsWith('//')) {
        return full
      }
      // 跳过 JSON 冒号前缀中已经被上面处理的引号键
      if (lead === '' && rawVal.startsWith('"')) {
        const nextVal = replacer(key, rawVal)
        return nextVal === null ? full : `${lead}${key}${separator}${nextVal}`
      }
      const nextVal = replacer(key, rawVal)
      return nextVal === null ? full : `${lead}${key}${separator}${nextVal}`
    },
  )

  return processed
}

export function restoreRedactedText(text: string, tokens: Record<string, string>): string {
  if (!text || !tokens || Object.keys(tokens).length === 0) return text
  return text.replace(/__NOKUO_[A-Z0-9_]+__/g, (placeholder) =>
    Object.prototype.hasOwnProperty.call(tokens, placeholder) ? tokens[placeholder] : placeholder,
  )
}

export function restoreRedactedValue<T>(value: T, tokens: Record<string, string>): T {
  if (!tokens || Object.keys(tokens).length === 0) return value
  if (typeof value === 'string') {
    return restoreRedactedText(value, tokens) as unknown as T
  }
  if (Array.isArray(value)) {
    return value.map((item) => restoreRedactedValue(item, tokens)) as unknown as T
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = restoreRedactedValue(v, tokens)
    }
    return out as T
  }
  return value
}
