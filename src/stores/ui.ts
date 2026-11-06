import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { browserStorage } from '@/services/browser-storage'
import { ROOT_CATEGORIES, SPECIAL_CATEGORIES } from './files'

export type PreviewDevice = 'desktop' | 'tablet' | 'mobile'

export interface SidebarCategoryConfig {
  id: string
  visible: boolean
}

const SIDEBAR_CONFIG_KEY = 'nokuo_sidebar_config'
const LEGACY_SIDEBAR_CONFIG_KEY = 'melon_sidebar_config'
const EDITOR_FULL_WIDTH_KEY = 'nokuo_editor_full_width'
const LEGACY_EDITOR_FULL_WIDTH_KEY = 'melon_editor_full_width'

const defaultSidebarConfig: SidebarCategoryConfig[] = [
  { id: ROOT_CATEGORIES.NOTES, visible: true },
  { id: ROOT_CATEGORIES.SNIPPETS, visible: true },
  { id: ROOT_CATEGORIES.DIARIES, visible: true },
  { id: SPECIAL_CATEGORIES.RECENT, visible: true },
  { id: SPECIAL_CATEGORIES.FAVORITES, visible: true },
  { id: ROOT_CATEGORIES.TRASH, visible: true },
]

export const useUiStore = defineStore('ui', () => {
  const isNavCollapsed = ref(false)
  const isSettingsOpen = ref(false)
  const isVaultMenuOpen = ref(false)
  const isPresentationMode = ref(false)
  const isDevicePreviewMode = ref(false)
  const isEditorFullWidth = ref(false)
  const previewDevice = ref<PreviewDevice>('desktop')
  const showToc = ref(true)
  const sidebarCategories = ref<SidebarCategoryConfig[]>([])

  try {
    const savedEditorFullWidth = browserStorage.getJsonWithFallback<boolean>(EDITOR_FULL_WIDTH_KEY, LEGACY_EDITOR_FULL_WIDTH_KEY)
    if (typeof savedEditorFullWidth === 'boolean') {
      isEditorFullWidth.value = savedEditorFullWidth
    }
  } catch {
    isEditorFullWidth.value = false
  }

  function loadSidebarConfig() {
    try {
      const saved = browserStorage.getJsonWithFallback<SidebarCategoryConfig[]>(SIDEBAR_CONFIG_KEY, LEGACY_SIDEBAR_CONFIG_KEY)
      if (Array.isArray(saved) && saved.length > 0) {
        const savedMap = new Map(saved.map(c => [c.id, c]))
        const merged = defaultSidebarConfig.map(defaultItem => {
          const savedItem = savedMap.get(defaultItem.id)
          return savedItem ? { ...defaultItem, visible: savedItem.visible } : { ...defaultItem }
        })
        sidebarCategories.value = merged
        saveSidebarConfig()
      } else {
        sidebarCategories.value = [...defaultSidebarConfig]
      }
    } catch {
      sidebarCategories.value = [...defaultSidebarConfig]
    }
  }

  function saveSidebarConfig() {
    browserStorage.setJson(SIDEBAR_CONFIG_KEY, sidebarCategories.value)
  }

  function setCategoryVisible(id: string, visible: boolean) {
    const cat = sidebarCategories.value.find(c => c.id === id)
    if (cat) {
      cat.visible = visible
      saveSidebarConfig()
    }
  }

  function setCategoryOrder(ids: string[]) {
    const configMap = new Map(sidebarCategories.value.map(c => [c.id, c]))
    const ordered = ids.map(id => configMap.get(id) || { id, visible: true })
    for (const cat of sidebarCategories.value) {
      if (!ids.includes(cat.id)) {
        ordered.push(cat)
      }
    }
    sidebarCategories.value = ordered
    saveSidebarConfig()
  }

  loadSidebarConfig()

  watch(sidebarCategories, () => { saveSidebarConfig() }, { deep: true })
  watch(isEditorFullWidth, (value) => {
    browserStorage.setJson(EDITOR_FULL_WIDTH_KEY, value)
  })

  function toggleNav() {
    isNavCollapsed.value = !isNavCollapsed.value
  }

  function setPreviewDevice(device: PreviewDevice) {
    previewDevice.value = device
  }

  function toggleEditorFullWidth() {
    isEditorFullWidth.value = !isEditorFullWidth.value
  }

  function setEditorFullWidth(value: boolean) {
    isEditorFullWidth.value = value
  }

  function togglePresentationMode() {
    isPresentationMode.value = !isPresentationMode.value
  }

  function toggleDevicePreviewMode() {
    isDevicePreviewMode.value = !isDevicePreviewMode.value
  }

  function setSettingsOpen(isOpen: boolean) {
    isSettingsOpen.value = isOpen
  }

  function setVaultMenuOpen(isOpen: boolean) {
    isVaultMenuOpen.value = isOpen
  }

  return {
    isNavCollapsed,
    isSettingsOpen,
    isVaultMenuOpen,
    isPresentationMode,
    isDevicePreviewMode,
    isEditorFullWidth,
    previewDevice,
    showToc,
    sidebarCategories,
    toggleNav,
    setPreviewDevice,
    toggleEditorFullWidth,
    setEditorFullWidth,
    togglePresentationMode,
    toggleDevicePreviewMode,
    setSettingsOpen,
    setVaultMenuOpen,
    setCategoryVisible,
    setCategoryOrder,
  }
})
