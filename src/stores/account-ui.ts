import { defineStore } from 'pinia'
import { ref } from 'vue'

export type AccountAuthMode = 'login' | 'register'

export const useAccountUiStore = defineStore('account-ui', () => {
  const authDialogVisible = ref(false)
  const authDialogMode = ref<AccountAuthMode>('login')

  const openAuthDialog = (mode: AccountAuthMode = 'login') => {
    authDialogMode.value = mode
    authDialogVisible.value = true
  }

  const closeAuthDialog = () => {
    authDialogVisible.value = false
  }

  return {
    authDialogVisible,
    authDialogMode,
    openAuthDialog,
    closeAuthDialog,
  }
})
