import { defineStore } from 'pinia'
import { ref, watch, computed } from 'vue'
import { createThemeRuntime } from '@/services/theme-runtime'
// Use ?inline to get the CSS content as a string
import githubLight from 'highlight.js/styles/github.css?inline'
import githubDark from 'highlight.js/styles/github-dark.css?inline'
import atomOneLight from 'highlight.js/styles/atom-one-light.css?inline'
import atomOneDark from 'highlight.js/styles/atom-one-dark.css?inline'
import monokai from 'highlight.js/styles/monokai.css?inline'
import vs2015 from 'highlight.js/styles/vs2015.css?inline'
import dracula from 'highlight.js/styles/base16/dracula.css?inline'
import nord from 'highlight.js/styles/nord.css?inline'
import solarizedLight from 'highlight.js/styles/base16/solarized-light.css?inline'
import solarizedDark from 'highlight.js/styles/base16/solarized-dark.css?inline'
import materialDarker from 'highlight.js/styles/base16/material-darker.css?inline'

export type ThemeType = 'light' | 'dark'
export type CodeThemeId = 
  | 'github-light' | 'atom-one-light' | 'solarized-light'
  | 'github-dark' | 'atom-one-dark' | 'monokai' | 'vs2015' | 'dracula' | 'nord' | 'solarized-dark' | 'material-darker'

interface ThemeConfig {
  name: string
  type: ThemeType
  css: string
  vars: Record<string, string>
}

const themeConfigs: Record<CodeThemeId, ThemeConfig> = {
  'github-light': {
    name: 'GitHub Light',
    type: 'light',
    css: githubLight,
    vars: {
      '--code-bg': '#ffffff',
      '--code-text': '#24292e',
      '--code-header-bg': '#f6f8fa',
      '--code-header-border': '#d0d7de',
      '--code-header-text': '#24292f',
    }
  },
  'atom-one-light': {
    name: 'Atom One Light',
    type: 'light',
    css: atomOneLight,
    vars: {
      '--code-bg': '#fafafa',
      '--code-text': '#383a42',
      '--code-header-bg': '#f0f0f0',
      '--code-header-border': '#e1e4e8',
      '--code-header-text': '#383a42',
    }
  },
  'solarized-light': {
    name: 'Solarized Light',
    type: 'light',
    css: solarizedLight,
    vars: {
      '--code-bg': '#fdf6e3',
      '--code-text': '#586e75',
      '--code-header-bg': '#eee8d5',
      '--code-header-border': '#93a1a1',
      '--code-header-text': '#657b83',
    }
  },
  'github-dark': {
    name: 'GitHub Dark',
    type: 'dark',
    css: githubDark,
    vars: {
      '--code-bg': '#0d1117',
      '--code-text': '#c9d1d9',
      '--code-header-bg': '#161b22',
      '--code-header-border': '#30363d',
      '--code-header-text': '#c9d1d9',
    }
  },
  'atom-one-dark': {
    name: 'Atom One Dark',
    type: 'dark',
    css: atomOneDark,
    vars: {
      '--code-bg': '#282c34',
      '--code-text': '#abb2bf',
      '--code-header-bg': '#21252b',
      '--code-header-border': '#181a1f',
      '--code-header-text': '#abb2bf',
    }
  },
  'monokai': {
    name: 'Monokai',
    type: 'dark',
    css: monokai,
    vars: {
      '--code-bg': '#272822',
      '--code-text': '#dddddd',
      '--code-header-bg': '#1e1f1c',
      '--code-header-border': '#171814',
      '--code-header-text': '#f8f8f2',
    }
  },
  'vs2015': {
    name: 'VS 2015',
    type: 'dark',
    css: vs2015,
    vars: {
      '--code-bg': '#1e1e1e',
      '--code-text': '#dcdcdc',
      '--code-header-bg': '#2d2d30',
      '--code-header-border': '#333333',
      '--code-header-text': '#d4d4d4',
    }
  },
  'dracula': {
    name: 'Dracula',
    type: 'dark',
    css: dracula,
    vars: {
      '--code-bg': '#282a36',
      '--code-text': '#e9e9f4',
      '--code-header-bg': '#21222c',
      '--code-header-border': '#6272a4',
      '--code-header-text': '#f8f8f2',
    }
  },
  'nord': {
    name: 'Nord',
    type: 'dark',
    css: nord,
    vars: {
      '--code-bg': '#2e3440',
      '--code-text': '#d8dee9',
      '--code-header-bg': '#3b4252',
      '--code-header-border': '#434c5e',
      '--code-header-text': '#d8dee9',
    }
  },
  'solarized-dark': {
    name: 'Solarized Dark',
    type: 'dark',
    css: solarizedDark,
    vars: {
      '--code-bg': '#002b36',
      '--code-text': '#93a1a1',
      '--code-header-bg': '#073642',
      '--code-header-border': '#586e75',
      '--code-header-text': '#839496',
    }
  },
  'material-darker': {
    name: 'Material Darker',
    type: 'dark',
    css: materialDarker,
    vars: {
      '--code-bg': '#212121',
      '--code-text': '#eeffff',
      '--code-header-bg': '#303030',
      '--code-header-border': '#424242',
      '--code-header-text': '#eeffff',
    }
  }
}

const getFontFamily = () => "'JetBrainsMono', 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"

const getInlineCodeStyle = (isDark: boolean, fontFamily: string) => {
  if (isDark) {
    return `
      /* Inline code style for Dark mode */
      .editor-inline-code {
        background-color: color-mix(in srgb, var(--app-surface-subtle) 84%, var(--app-surface));
        border: 1px solid color-mix(in srgb, var(--app-border-soft) 82%, transparent);
        border-radius: 7px;
        padding: 0.14em 0.42em;
        font-family: ${fontFamily};
        font-size: 0.9em;
        color: color-mix(in srgb, var(--app-text-primary) 96%, var(--app-text-secondary));
      }
    `
  }

  return `
    /* Inline code style for Light mode */
    .editor-inline-code {
      background-color: color-mix(in srgb, var(--app-surface-subtle) 78%, var(--app-surface));
      border: 1px solid color-mix(in srgb, var(--app-border-soft) 80%, transparent);
      border-radius: 7px;
      padding: 0.14em 0.42em;
      font-family: ${fontFamily};
      font-size: 0.9em;
      color: color-mix(in srgb, var(--app-text-primary) 96%, var(--app-text-secondary));
    }
  `
}

const themeRuntime = createThemeRuntime({
  themeConfigs,
  getFontFamily,
  getInlineCodeStyle,
})

export const useThemeStore = defineStore('theme', () => {
  const theme = ref<ThemeType>('light')
  const preferredCodeTheme = ref<CodeThemeId>('github-light')
  
  // Code block display settings
  const codeFontSize = ref(14)
  const codeShowLineNumbers = ref(true)
  const codeWrapLines = ref(false)

  theme.value = themeRuntime.loadTheme()
  preferredCodeTheme.value = themeRuntime.loadCodeTheme(theme.value)
  const codeDisplaySettings = themeRuntime.loadCodeDisplaySettings()
  codeFontSize.value = codeDisplaySettings.fontSize
  codeShowLineNumbers.value = codeDisplaySettings.showLineNumbers
  codeWrapLines.value = codeDisplaySettings.wrapLines

  // Apply theme to document
  const applyTheme = () => {
    themeRuntime.applyTheme(theme.value, preferredCodeTheme.value)
  }

  // Watch for changes
  watch([theme, preferredCodeTheme], () => {
    applyTheme()
  }, { immediate: true })

  // Watch settings changes to save them
  watch([codeFontSize, codeShowLineNumbers, codeWrapLines], () => {
    themeRuntime.saveCodeDisplaySettings(
      codeFontSize.value,
      codeShowLineNumbers.value,
      codeWrapLines.value
    )
  })

  function toggleTheme() {
    theme.value = theme.value === 'light' ? 'dark' : 'light'
  }

  function setTheme(newTheme: ThemeType) {
    theme.value = newTheme
  }

  function setCodeTheme(codeThemeId: CodeThemeId) {
    preferredCodeTheme.value = codeThemeId
  }

  // Expose available options for UI
  const allCodeThemes = computed(() => 
    Object.entries(themeConfigs)
      .map(([id, conf]) => ({ id, name: conf.name, type: conf.type }))
  )

  return {
    theme,
    preferredCodeTheme,
    allCodeThemes,
    codeFontSize,
    codeShowLineNumbers,
    codeWrapLines,
    toggleTheme,
    setTheme,
    setCodeTheme
  }
})
