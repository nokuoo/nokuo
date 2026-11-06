import { ref, onMounted } from 'vue'

const STORAGE_KEY = 'tiptap-recent-colors'

export interface ColorObject {
  type: 'text' | 'highlight'
  value: string
  label?: string
}

export type RecentColor = ColorObject

export function getColorByValue(value: string, colors: any[]) {
  return colors.find(c => c.value === value) || {
    value,
    label: value,
    color: value
  }
}

export function useRecentColors() {
  const recentColors = ref<ColorObject[]>([])
  const isInitialized = ref(false)

  const loadColors = () => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        recentColors.value = JSON.parse(stored)
      }
    } catch (e) {
      console.warn('Failed to load recent colors', e)
    } finally {
      isInitialized.value = true
    }
  }

  const addRecentColor = (color: ColorObject) => {
    const existingIndex = recentColors.value.findIndex(
      c => c.value === color.value && c.type === color.type
    )

    if (existingIndex > -1) {
      recentColors.value.splice(existingIndex, 1)
    }

    recentColors.value.unshift(color)
    
    // Keep only last 10
    if (recentColors.value.length > 10) {
      recentColors.value.pop()
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recentColors.value))
    } catch (e) {
      console.warn('Failed to save recent colors', e)
    }
  }

  onMounted(() => {
    loadColors()
  })

  return {
    recentColors,
    addRecentColor,
    isInitialized
  }
}
