import { describe, expect, it } from 'vitest'
import { createThemeRuntime } from '@/services/theme-runtime'

const makeRuntime = (css: string) =>
  createThemeRuntime({
    themeConfigs: {
      test: { css, vars: { '--code-bg': '#000' } },
    } as any,
    getFontFamily: () => 'monospace',
    getInlineCodeStyle: () => '',
  })

const applyAndGetCss = (css: string): string => {
  const runtime = makeRuntime(css)
  runtime.applyTheme('dark', 'test' as any)
  return document.getElementById('hljs-theme-style')?.textContent ?? ''
}

describe('theme-runtime', () => {
  it('scopes highlight.js theme selectors to code blocks so editor content styles do not override them', () => {
    const css = applyAndGetCss(`
      pre code.hljs { display: block; }
      code.hljs { padding: 3px 5px; }
      .hljs { color: #ddd; background: #272822; }
      .hljs-string, .hljs-variable { color: #a6e22e; }
    `)

    expect(css).toContain('.code-block-wrapper pre code.hljs')
    expect(css).toContain('.code-block-wrapper code.hljs')
    expect(css).toContain('.code-block-wrapper .hljs')
    expect(css).toContain('.code-block-wrapper .hljs-string')
    expect(css).toContain('.code-block-wrapper .hljs-variable')
  })

  it('scopes rules inside @media blocks', () => {
    const css = applyAndGetCss(`
      .hljs { color: #ddd; }
      @media screen and (-ms-high-contrast: active) {
        .hljs { color: #fff; }
        .hljs-keyword { font-weight: bold; }
      }
    `)

    // Regular rule scoped
    expect(css).toContain('.code-block-wrapper .hljs')
    // @media block preserved with scoped inner rules
    expect(css).toContain('@media screen and (-ms-high-contrast:active)')
    expect(css).toContain('.code-block-wrapper .hljs-keyword{font-weight:bold}')
  })

  it('does NOT scope rules inside @keyframes', () => {
    const css = applyAndGetCss(`
      .hljs { color: #ddd; }
      @keyframes fade {
        from { opacity: 0; }
        to { opacity: 1; }
      }
    `)

    // Regular rule scoped
    expect(css).toContain('.code-block-wrapper .hljs')
    // @keyframes inner selectors NOT scoped
    expect(css).toMatch(/@keyframes fade\{from\{opacity:0\}to\{opacity:1\}\}/)
  })

  it('does not double-scope already-scoped selectors', () => {
    const css = applyAndGetCss(`
      .code-block-wrapper .hljs { color: #ddd; }
      .hljs-keyword { color: blue; }
    `)

    // Already scoped — should not have double prefix
    expect(css).not.toContain('.code-block-wrapper .code-block-wrapper')
    // Unscoped one gets scoped
    expect(css).toContain('.code-block-wrapper .hljs-keyword')
  })

  it('handles complex selectors with combinators', () => {
    const css = applyAndGetCss(`
      .hljs > .hljs-keyword + .hljs-string { color: green; }
      .hljs-title.class_ { color: purple; }
    `)

    expect(css).toContain('.code-block-wrapper .hljs>.hljs-keyword+.hljs-string')
    expect(css).toContain('.code-block-wrapper .hljs-title.class_')
  })
})
