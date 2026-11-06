<template>
  <node-view-wrapper class="code-block-wrapper">
    <div class="code-block-header">
      <div class="header-left">
        <div class="select-wrapper">
          <select 
            contenteditable="false" 
            :value="selectedLanguage"
            @change="onChange"
            class="lang-select flat-select"
          >
            <option value="">{{ $t('editor.code.auto') }}</option>
            <option disabled>---</option>
            <option v-for="lang in languages" :key="lang" :value="lang">
              {{ lang }}
            </option>
          </select>
          <ChevronDown :size="12" class="select-arrow" />
        </div>
      </div>
      
      <div class="header-right">
        <!-- 主题切换下拉菜单 -->
        <div class="select-wrapper theme-wrapper">
          <select 
            contenteditable="false"
            :value="currentCodeTheme"
            @change="onThemeChange"
            class="theme-select flat-select"
            :title="isDark ? $t('editor.code.switchThemeDark') : $t('editor.code.switchThemeLight')"
          >
            <option 
              v-for="theme in availableThemes" 
              :key="theme.id" 
              :value="theme.id"
            >
              {{ theme.name }}
            </option>
          </select>
          <ChevronDown :size="12" class="select-arrow" />
        </div>

        <!-- Settings Button & Menu -->
        <div class="settings-container" ref="settingsMenuRef">
          <div 
            class="action-btn" 
            @click="showSettings = !showSettings" 
            :class="{ active: showSettings }"
            :title="$t('editor.code.settings')"
          >
            <Settings :size="14" />
          </div>
          
          <div v-if="showSettings" class="settings-menu">
            <div class="settings-item">
              <span>{{ $t('editor.code.fontSize') }}</span>
              <div class="font-size-controls">
                <button @click="fontSize = Math.max(10, fontSize - 1)">-</button>
                <span>{{ fontSize }}px</span>
                <button @click="fontSize = Math.min(24, fontSize + 1)">+</button>
              </div>
            </div>
            
            <label class="settings-item toggle-item">
              <span>{{ $t('editor.code.lineNumbers') }}</span>
              <input type="checkbox" v-model="showLineNumbers">
            </label>
            
            <label class="settings-item toggle-item">
              <span>{{ $t('editor.code.wrapLines') }}</span>
              <input type="checkbox" v-model="wrapLines">
            </label>
          </div>
        </div>

        <div class="action-btn" @click="copyCode" :title="$t('editor.code.copy')">
          <span v-if="copied">
             <Check :size="14" />
          </span>
          <span v-else>
            <Copy :size="14" />
          </span>
        </div>
      </div>
    </div>
    <div class="code-content" :class="{ 'with-line-numbers': showLineNumbers }">
      <div v-if="showLineNumbers" class="line-numbers" contenteditable="false" :style="{ fontSize: `${fontSize}px` }">
        <div v-for="n in lineCount" :key="n" class="line-number">{{ n }}</div>
      </div>
      <pre spellcheck="false" :style="{ 
        fontSize: `${fontSize}px`,
        whiteSpace: wrapLines ? 'pre-wrap' : 'pre' 
      }"><node-view-content as="code" class="hljs" spellcheck="false" /></pre>
    </div>
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { nodeViewProps, NodeViewWrapper, NodeViewContent } from '@tiptap/vue-3'
import { ref, computed, watch } from 'vue'
import { Copy, Check, Sun, Moon, Trash2, Settings, ChevronDown } from 'lucide-vue-next'
import { useThemeStore } from '@/stores/theme'
import { useOnClickOutside } from '@/hooks/use-on-click-outside'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const props = defineProps(nodeViewProps)
const themeStore = useThemeStore()

const isDark = computed(() => themeStore.theme === 'dark')
const showSettings = ref(false)
const settingsMenuRef = ref<HTMLElement | null>(null)

// Settings from store
const fontSize = computed({
  get: () => themeStore.codeFontSize,
  set: (val) => themeStore.codeFontSize = val
})

const showLineNumbers = computed({
  get: () => themeStore.codeShowLineNumbers,
  set: (val) => themeStore.codeShowLineNumbers = val
})

const wrapLines = computed({
  get: () => themeStore.codeWrapLines,
  set: (val) => themeStore.codeWrapLines = val
})

// Line numbers logic
const lineCount = ref(1)
const updateLineCount = () => {
  const text = props.node.textContent
  lineCount.value = text.split('\n').length
}

watch(() => props.node.textContent, updateLineCount, { immediate: true })

// Close settings when clicking outside
useOnClickOutside(settingsMenuRef, () => {
  showSettings.value = false
})

// 获取当前适用的代码主题列表
const availableThemes = computed(() => {
  return themeStore.allCodeThemes
})

// 获取当前选中的代码主题ID
const currentCodeTheme = computed(() => {
  return themeStore.preferredCodeTheme
})

const languages = [
  'javascript',
  'typescript',
  'css',
  'html',
  'json',
  'python',
  'java',
  'c',
  'cpp',
  'csharp',
  'go',
  'rust',
  'php',
  'ruby',
  'swift',
  'kotlin',
  'sql',
  'bash',
  'yaml',
  'xml',
  'markdown',
  'dockerfile',
  'graphql'
]

const copied = ref(false)
const selectedLanguage = computed(() => props.node.attrs.language ?? '')

function onChange(event: Event) {
  const target = event.target as HTMLSelectElement
  props.updateAttributes({ language: target.value || null })
}

function onThemeChange(event: Event) {
  const target = event.target as HTMLSelectElement
  themeStore.setCodeTheme(target.value as any)
}

function toggleTheme() {
  themeStore.toggleTheme()
}

function copyCode() {
  const code = props.node.textContent
  navigator.clipboard.writeText(code)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

function deleteBlock() {
  props.deleteNode()
}
</script>

<style scoped>
.code-block-wrapper {
  position: relative;
  background: var(--code-bg, var(--tt-gray-light-50));
  border-radius: 14px;
  margin: 1.6rem 0;
  box-shadow: 0 10px 24px color-mix(in srgb, var(--app-text-primary) 5%, transparent);
  overflow: hidden;
  border: 1px solid var(--code-header-border, var(--tt-gray-light-200));
}

.code-block-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 14px;
  background: var(--code-header-bg, var(--tt-gray-light-100));
  border-bottom: 1px solid var(--code-header-border, var(--tt-gray-light-200));
  user-select: none;
  color: var(--code-header-text, var(--tt-gray-light-700));
  min-height: 40px;
}

.header-left, .header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* Flat Select Styles */
.select-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.select-arrow {
  position: absolute;
  right: 6px;
  pointer-events: none;
  opacity: 0.6;
}

.flat-select {
  appearance: none;
  -webkit-appearance: none;
  font-family: inherit;
  font-size: 12px;
  color: var(--code-header-text);
  background: transparent;
  border: none;
  border-radius: 6px;
  padding: 5px 22px 5px 8px;
  cursor: pointer;
  outline: none;
  transition: background 0.2s, color 0.2s;
}

.flat-select:hover {
  background: color-mix(in srgb, var(--code-header-text) 10%, transparent);
}

.flat-select option {
  background: var(--code-header-bg);
  color: var(--code-header-text);
}

/* Settings Menu */
.settings-container {
  position: relative;
}

.settings-menu {
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 8px;
  background: var(--code-header-bg);
  border: 1px solid var(--code-header-border);
  border-radius: 10px;
  padding: 8px;
  box-shadow: var(--app-shadow-popover);
  z-index: 100;
  min-width: 180px;
  color: var(--code-header-text);
}

.settings-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 8px;
  font-size: 13px;
}

.toggle-item {
  cursor: pointer;
}

.toggle-item:hover {
  background: color-mix(in srgb, var(--code-header-text) 10%, transparent);
  border-radius: 6px;
}

.font-size-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  background: color-mix(in srgb, var(--code-header-text) 8%, transparent);
  border-radius: 6px;
  padding: 2px;
}

.font-size-controls button {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0 6px;
  font-size: 14px;
}

.font-size-controls button:hover {
  background: color-mix(in srgb, var(--code-header-text) 10%, transparent);
  border-radius: 4px;
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  cursor: pointer;
  color: inherit;
  transition: all 0.2s;
}

.action-btn:hover, .action-btn.active {
  background: color-mix(in srgb, var(--code-header-text) 10%, transparent);
}

.code-content {
  position: relative;
  background: var(--code-bg);
  display: flex;
}

.code-content.with-line-numbers {
  padding-left: 0;
}

.line-numbers {
  flex-shrink: 0;
  padding: 1rem 0.65rem;
  text-align: right;
  border-right: 1px solid var(--code-header-border);
  background: var(--code-header-bg);
  color: var(--code-header-text);
  opacity: 0.58;
  user-select: none;
  font-family: var(--code-font-family);
  /* font-size is now controlled by style binding */
  line-height: 1.65;
}

.line-number {
  padding: 0 0.5rem;
}

/* Override default pre style */
:deep(pre) {
  flex-grow: 1;
  background: transparent !important;
  margin: 0 !important;
  padding: 1rem 1.25rem 1.1rem !important;
  font-family: var(--code-font-family) !important;
  line-height: 1.65;
  overflow-x: auto;
  tab-size: 2;
  border-radius: 0 !important;
}

:deep(code) {
  font-family: inherit;
  background: none !important;
  border: none !important;
  border-radius: 0 !important;
  padding: 0 !important;
  display: block;
  font-size: inherit !important;
  box-shadow: none !important;
}
</style>
