import { browserStorage } from '@/services/browser-storage'
import type { CodeThemeId, ThemeType } from '@/stores/theme'
import * as csstree from 'css-tree'

interface ThemeConfig {
  css: string
  vars: Record<string, string>
}

interface ThemeRuntimeOptions {
  themeConfigs: Record<CodeThemeId, ThemeConfig>
  getFontFamily: () => string
  getInlineCodeStyle: (isDark: boolean, fontFamily: string) => string
}

const THEME_KEY = 'nokuo-theme'
const LEGACY_THEME_KEY = 'melon-theme'
const CODE_THEME_KEY = 'nokuo-code-theme'
const LEGACY_CODE_THEME_KEY = 'melon-code-theme'
const CODE_FONT_SIZE_KEY = 'nokuo-code-font-size'
const LEGACY_CODE_FONT_SIZE_KEY = 'melon-code-font-size'
const CODE_LINE_NUMBERS_KEY = 'nokuo-code-line-numbers'
const LEGACY_CODE_LINE_NUMBERS_KEY = 'melon-code-line-numbers'
const CODE_WRAP_LINES_KEY = 'nokuo-code-wrap-lines'
const LEGACY_CODE_WRAP_LINES_KEY = 'melon-code-wrap-lines'
const CODE_BLOCK_THEME_SCOPE = '.code-block-wrapper'

/**
 * Scope highlight.js theme CSS selectors to `.code-block-wrapper` using a
 * proper CSS parser (css-tree) instead of fragile regex matching.
 *
 * - Regular rules: selectors are prefixed with `.code-block-wrapper `
 * - `@media` / `@supports`: inner rules are scoped (the at-rule wrapper is preserved)
 * - `@keyframes`: inner rules are NOT scoped (they contain animation frames, not selectors)
 * - Already-scoped selectors are left untouched
 */
const scopeCodeThemeCss = (css: string): string => {
  const ast = csstree.parse(css)

  // Collect rule nodes first — modifying the AST during a walk is unsafe.
  const rulesToScope: csstree.Rule[] = []
  let insideKeyframes = false

  csstree.walk(ast, {
    enter(node) {
      if (node.type === 'Atrule' && node.name === 'keyframes') {
        insideKeyframes = true
      }
      if (node.type === 'Rule' && !insideKeyframes) {
        rulesToScope.push(node)
      }
    },
    leave(node) {
      if (node.type === 'Atrule' && node.name === 'keyframes') {
        insideKeyframes = false
      }
    },
  })

  for (const rule of rulesToScope) {
    const selectorList = rule.prelude
    if (!selectorList || selectorList.type !== 'SelectorList') continue

    selectorList.children.forEach((selectorNode) => {
      if (selectorNode.type !== 'Selector') return
      const selector = selectorNode as csstree.Selector
      const text = csstree.generate(selector).trim()
      if (text.startsWith(CODE_BLOCK_THEME_SCOPE)) return

      const prefix = csstree.parse(CODE_BLOCK_THEME_SCOPE, { context: 'selector' }) as csstree.Selector
      selector.children.prependData({ type: 'WhiteSpace', value: ' ' })
      selector.children.prependList(prefix.children)
    })
  }

  return csstree.generate(ast)
}

export const createThemeRuntime = ({
  themeConfigs,
  getFontFamily,
  getInlineCodeStyle,
}: ThemeRuntimeOptions) => {
  let codeStyle: HTMLStyleElement | null = null
  let varStyle: HTMLStyleElement | null = null

  const ensureStyleElement = (id: string) => {
    const existing = document.getElementById(id) as HTMLStyleElement | null
    if (existing) return existing

    const style = document.createElement('style')
    style.id = id
    document.head.appendChild(style)
    return style
  }

  const ensureRuntimeStyles = () => {
    codeStyle ||= ensureStyleElement('hljs-theme-style')
    varStyle ||= ensureStyleElement('code-block-vars')
  }

  const loadTheme = (): ThemeType => {
    const savedTheme = browserStorage.getStringWithFallback(THEME_KEY, LEGACY_THEME_KEY)
    if (savedTheme === 'light' || savedTheme === 'dark') {
      return savedTheme
    }

    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark'
    }

    return 'light'
  }

  const loadCodeTheme = (fallbackTheme: ThemeType): CodeThemeId => {
    const savedCodeTheme = browserStorage.getStringWithFallback(CODE_THEME_KEY, LEGACY_CODE_THEME_KEY)
    if (savedCodeTheme && themeConfigs[savedCodeTheme as CodeThemeId]) {
      return savedCodeTheme as CodeThemeId
    }

    return fallbackTheme === 'dark' ? 'github-dark' : 'github-light'
  }

  const loadCodeDisplaySettings = () => ({
    fontSize: parseInt(browserStorage.getStringWithFallback(CODE_FONT_SIZE_KEY, LEGACY_CODE_FONT_SIZE_KEY) || '14', 10),
    showLineNumbers: browserStorage.getStringWithFallback(CODE_LINE_NUMBERS_KEY, LEGACY_CODE_LINE_NUMBERS_KEY) !== 'false',
    wrapLines: browserStorage.getStringWithFallback(CODE_WRAP_LINES_KEY, LEGACY_CODE_WRAP_LINES_KEY) === 'true',
  })

  const saveThemeSettings = (theme: ThemeType, codeThemeId: CodeThemeId) => {
    browserStorage.setString(THEME_KEY, theme)
    browserStorage.setString(CODE_THEME_KEY, codeThemeId)
  }

  const saveCodeDisplaySettings = (fontSize: number, showLineNumbers: boolean, wrapLines: boolean) => {
    browserStorage.setString(CODE_FONT_SIZE_KEY, fontSize.toString())
    browserStorage.setString(CODE_LINE_NUMBERS_KEY, showLineNumbers.toString())
    browserStorage.setString(CODE_WRAP_LINES_KEY, wrapLines.toString())
  }

  const applyTheme = (theme: ThemeType, codeThemeId: CodeThemeId) => {
    ensureRuntimeStyles()

    document.documentElement.setAttribute('data-theme', theme)
    document.documentElement.classList.toggle('dark', theme === 'dark')

    const config = themeConfigs[codeThemeId]
    codeStyle!.textContent = scopeCodeThemeCss(config.css)

    let varsCss = ':root {\n'
    for (const [key, value] of Object.entries(config.vars)) {
      varsCss += `  ${key}: ${value};\n`
    }
    varsCss += `  --code-font-family: ${getFontFamily()};\n`
    varsCss += '}\n'
    varsCss += getInlineCodeStyle(theme === 'dark', getFontFamily())

    varStyle!.textContent = varsCss
    saveThemeSettings(theme, codeThemeId)
  }

  return {
    loadTheme,
    loadCodeTheme,
    loadCodeDisplaySettings,
    saveCodeDisplaySettings,
    applyTheme,
  }
}
