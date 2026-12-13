import { beforeEach, describe, expect, it } from 'vitest'
import {
  analyzeClipboardCandidate,
  dismissClipboardText,
  markSelfCopied,
  resetClipboardMonitorState,
} from '../clipboard-monitor'

describe('clipboard-monitor', () => {
  beforeEach(() => {
    resetClipboardMonitorState()
  })

  it('detects database connection strings and env snippets locally', () => {
    const dbCandidate = analyzeClipboardCandidate('mysql://admin:Pass1234@10.0.1.50:3306/prod_db')
    expect(dbCandidate).not.toBeNull()
    expect(dbCandidate?.result?.suggestedType).toBe('database')
    // 横幅摘要中不应直接泄露明文密码
    expect(dbCandidate?.safeSummary).not.toContain('Pass1234')

    const envCandidate = analyzeClipboardCandidate('DB_HOST=10.0.0.5\nDB_PASSWORD=SecretPassword!\nDB_USER=root')
    expect(envCandidate).not.toBeNull()

    const singleSecretLine = analyzeClipboardCandidate('DATABASE_PASSWORD=MySuperSecretValue123')
    expect(singleSecretLine).not.toBeNull()
  })

  it('ignores normal non-config text to avoid false positive banners', () => {
    expect(analyzeClipboardCandidate('hello world')).toBeNull()
    expect(analyzeClipboardCandidate('今天晚上七点一起吃饭吧，顺便聊聊需求')).toBeNull()
    expect(analyzeClipboardCandidate('short')).toBeNull()
  })

  it('suppresses self-copied credentials and dismissed clipboard payloads', () => {
    const snippet = 'mysql://admin:Pass1234@10.0.1.50:3306/prod_db'
    markSelfCopied(snippet)
    expect(analyzeClipboardCandidate(snippet)).toBeNull()

    resetClipboardMonitorState()
    expect(analyzeClipboardCandidate(snippet)).not.toBeNull()
    dismissClipboardText(snippet)
    expect(analyzeClipboardCandidate(snippet)).toBeNull()
  })
})
