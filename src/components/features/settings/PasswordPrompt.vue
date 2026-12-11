<template>
  <Teleport to="body">
    <div class="password-modal-overlay" v-if="visible" @click.self="handleCancel">
      <div class="password-modal">
        <div class="modal-header">
          <h3>{{ title }}</h3>
        </div>
        
        <div class="hint-display" v-if="mode === 'input' && hint">
          {{ hint }}
        </div>

        <div class="input-container">
          <input 
            type="password" 
            v-model="password" 
            :placeholder="$t('common.enterPassword')"
            @keyup.enter="handleConfirm"
            ref="passwordInput"
            class="clean-input"
          />
        </div>
        
        <div class="input-container" v-if="mode === 'set'">
          <input 
            type="password" 
            v-model="confirmPassword" 
            :placeholder="$t('common.confirmPasswordPlaceholder')"
            @keyup.enter="handleConfirm"
            class="clean-input"
          />
        </div>

        <div class="input-container" v-if="mode === 'set'">
          <input 
            type="text" 
            v-model="passwordHint" 
            :placeholder="$t('common.passwordHint')"
            @keyup.enter="handleConfirm"
            class="clean-input"
          />
        </div>

        <div class="error-msg" v-if="error || errorMessage">{{ error || errorMessage }}</div>
        
        <div class="modal-actions">
          <button class="btn-text" @click="handleCancel">{{ $t('common.cancel') }}</button>
          <button class="btn-primary" @click="handleConfirm">{{ $t('common.confirm') }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{
  visible: boolean
  title: string
  mode: 'input' | 'set'
  errorMessage?: string
  hint?: string
}>()

const emit = defineEmits<{
  (e: 'confirm', password: string, hint?: string): void
  (e: 'cancel'): void
}>()

const password = ref('')
const confirmPassword = ref('')
const passwordHint = ref('')
const error = ref('')
const passwordInput = ref<HTMLInputElement>()

watch(() => props.visible, (val) => {
  if (val) {
    password.value = ''
    confirmPassword.value = ''
    passwordHint.value = ''
    error.value = ''
    nextTick(() => {
      passwordInput.value?.focus()
    })
  }
})

const handleConfirm = () => {
  if (!password.value) {
    error.value = t('common.passwordRequired')
    return
  }
  
  if (props.mode === 'set') {
    if (password.value !== confirmPassword.value) {
      error.value = t('common.passwordMismatch')
      return
    }
  }
  
  emit('confirm', password.value, passwordHint.value)
}

const handleCancel = () => {
  emit('cancel')
}
</script>

<style scoped>
.password-modal-overlay {
  position: fixed;
  inset: 0;
  background: var(--app-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  animation: fadeIn var(--app-motion-base);
}

.password-modal {
  background: var(--app-surface-elevated);
  padding: 24px;
  border-radius: var(--app-radius-xl);
  width: min(320px, calc(100vw - 32px));
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-popover);
  display: flex;
  flex-direction: column;
  gap: 16px;
  animation: scaleIn var(--app-motion-base);
}

.modal-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--app-text-primary);
  text-align: center;
}

.hint-display {
  font-size: 13px;
  color: var(--app-text-secondary);
  text-align: center;
  background: var(--app-surface-muted);
  padding: 8px;
  border-radius: var(--app-radius-lg);
  border: 1px solid var(--app-border-soft);
}

.input-container {
  width: 100%;
}

.clean-input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  outline: none;
  font-size: 14px;
  transition: border-color var(--app-motion-base), box-shadow var(--app-motion-base), background-color var(--app-motion-base);
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.clean-input:focus {
  border-color: var(--app-accent);
  background: var(--app-surface);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.error-msg {
  color: var(--app-danger);
  font-size: 12px;
  text-align: center;
}

.modal-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 8px;
}

.btn-text {
  background: none;
  border: none;
  color: var(--app-text-secondary);
  font-size: 13px;
  cursor: pointer;
  padding: 6px 12px;
  border-radius: var(--app-radius-md);
  transition: background-color var(--app-motion-base), color var(--app-motion-base);
}

.btn-text:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.btn-primary {
  background: var(--app-accent);
  color: var(--app-text-inverse);
  border: none;
  padding: 8px 20px;
  border-radius: var(--app-radius-lg);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color var(--app-motion-base), box-shadow var(--app-motion-base);
  box-shadow: none;
}

.btn-primary:hover {
  background: var(--app-accent-strong);
}

.btn-text:focus-visible,
.btn-primary:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes scaleIn {
  from { transform: scale(0.95); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
</style>
