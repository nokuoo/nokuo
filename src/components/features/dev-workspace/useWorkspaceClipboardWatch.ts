import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getActivePinia } from 'pinia'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { host } from '@/platform/host'
import {
  detectClipboardConfigCandidate,
  dismissClipboardText,
  type ClipboardConfigCandidate,
} from '@/services/clipboard-monitor'
import { useSettingsStore } from '@/stores/settings'
import { useVaultStore } from '@/stores/vault'

export interface UseWorkspaceClipboardWatchOptions {
  enabled: () => boolean
  isBlocked: () => boolean
  onPasteShortcut: (text: string) => void
  pollIntervalMs?: number
}

function isEditableElement(target: EventTarget | Element | null): boolean {
  if (!(target instanceof Element)) return false
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    return true
  }
  return Boolean((target as HTMLElement).isContentEditable || target.closest('[contenteditable="true"]'))
}

export function useWorkspaceClipboardWatch(options: UseWorkspaceClipboardWatchOptions) {
  const settingsStore = getActivePinia() ? useSettingsStore() : null
  const vaultStore = getActivePinia() ? useVaultStore() : null

  const candidate = ref<ClipboardConfigCandidate | null>(null)
  let checking = false
  let lastFocusScanAt = 0
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let unlistenFocusChanged: (() => void) | null = null

  const watchMode = computed(() => settingsStore?.aiConfig.clipboardWatchMode ?? 'on-focus')
  const isVaultUnlocked = computed(() => vaultStore?.state.isUnlocked ?? true)

  async function scanClipboardNow() {
    if (checking) return
    if (watchMode.value === 'off') {
      candidate.value = null
      return
    }
    if (!isVaultUnlocked.value || !options.enabled() || options.isBlocked()) return

    checking = true
    try {
      const detected = await detectClipboardConfigCandidate()
      if (!detected) {
        if (candidate.value) {
          // 剪贴板若已清空或切换为普通文本，同步收起旧横幅
          candidate.value = null
        }
        return
      }
      if (candidate.value?.fingerprint !== detected.fingerprint) {
        candidate.value = detected
      }
    } finally {
      checking = false
    }
  }

  function handleWindowFocus() {
    if (watchMode.value === 'on-focus' || watchMode.value === 'polling') {
      const now = Date.now()
      if (now - lastFocusScanAt < 150) return
      lastFocusScanAt = now
      void scanClipboardNow()
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      handleWindowFocus()
    }
  }

  function handleGlobalPaste(event: ClipboardEvent) {
    if (!isVaultUnlocked.value || !options.enabled() || options.isBlocked()) return
    if (isEditableElement(document.activeElement) || isEditableElement(event.target)) return
    const text = event.clipboardData?.getData('text/plain') || ''
    if (!text.trim()) return
    event.preventDefault()
    dismissClipboardText(text)
    candidate.value = null
    options.onPasteShortcut(text)
  }

  function hideCandidate() {
    candidate.value = null
  }

  function dismissCandidate() {
    if (candidate.value) {
      dismissClipboardText(candidate.value.text)
      candidate.value = null
    }
  }

  function consumeCandidate(): string {
    const text = candidate.value?.text || ''
    if (text) {
      dismissClipboardText(text)
    }
    candidate.value = null
    return text
  }

  function startOrStopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (watchMode.value !== 'polling') return
    pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && document.hasFocus()) {
        void scanClipboardNow()
      }
    }, options.pollIntervalMs ?? 2400)
  }

  watch(watchMode, (next) => {
    if (next === 'off') {
      candidate.value = null
    } else {
      void scanClipboardNow()
    }
    startOrStopPolling()
  })

  watch(isVaultUnlocked, (unlocked) => {
    if (unlocked) {
      void scanClipboardNow()
    } else {
      candidate.value = null
    }
  })

  onMounted(() => {
    window.addEventListener('focus', handleWindowFocus)
    window.addEventListener('paste', handleGlobalPaste)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    if (host.runtime.hasNativeHost) {
      void getCurrentWindow()
        .onFocusChanged(({ payload: focused }) => {
          if (focused) {
            handleWindowFocus()
          }
        })
        .then((unlisten) => {
          unlistenFocusChanged = unlisten
        })
        .catch(() => {
          // 浏览器降级或无原生窗口权限时保持 DOM focus 监听
        })
    }
    void scanClipboardNow()
    startOrStopPolling()
  })

  onBeforeUnmount(() => {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (unlistenFocusChanged) {
      unlistenFocusChanged()
      unlistenFocusChanged = null
    }
    window.removeEventListener('focus', handleWindowFocus)
    window.removeEventListener('paste', handleGlobalPaste)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })

  return {
    candidate,
    scanClipboardNow,
    hideCandidate,
    dismissCandidate,
    consumeCandidate,
  }
}
