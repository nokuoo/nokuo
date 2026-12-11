import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useUiStore = defineStore('ui', () => {
  const isNavCollapsed = ref(false)

  function toggleNav() {
    isNavCollapsed.value = !isNavCollapsed.value
  }

  return {
    isNavCollapsed,
    toggleNav,
  }
})
