<template>
  <node-view-wrapper class="credential-block-wrapper" :class="{ 'is-selected': selected }">
    <div class="credential-card" :class="{ 'is-unlocked': isUnlocked }">
      
      <!-- Locked State -->
      <div v-if="!isUnlocked" class="locked-state" @click="handleLockedClick">
        <div class="card-icon-wrapper">
          <LockKeyhole :size="20" />
        </div>
        <div class="card-content">
          <div class="card-title">{{ blockData?.meta?.title || $t('toolbar.lockedCredentials') }}</div>
          <div class="card-subtitle">
            {{ blockData?.secrets?.length || 0 }} {{ $t('editor.credential.secrets') }} · {{ $t('editor.secret.clickToUnlock') }}
          </div>
        </div>
        <div class="card-action">
           <span class="status-badge locked">{{ $t('toolbar.locked') }}</span>
        </div>
      </div>

      <!-- Unlocked State -->
      <div v-else class="unlocked-state">
        <!-- Header -->
        <div class="card-header">
          <div class="header-main">
            <div class="card-icon-wrapper unlocked">
              <Key :size="18" />
            </div>
            <input 
              v-model="blockData.meta.title" 
              class="card-title-input" 
              :placeholder="$t('editor.credential.credentialName')"
              @change="save"
            />
          </div>
          <div class="header-actions">
             <button @click="toggleAllMask" class="action-btn" :title="allRevealed ? $t('editor.credential.hideAll') : $t('editor.credential.revealAll')">
               <EyeOff v-if="allRevealed" :size="16" />
               <Eye v-else :size="16" />
             </button>
             <button @click="addSecret" class="action-btn primary" :title="$t('editor.credential.addSecret')">
               <Plus :size="16" />
             </button>
          </div>
        </div>

        <!-- Secrets List -->
        <div class="secrets-list">
          <div v-for="(secret, index) in blockData.secrets" :key="secret.id" class="secret-row">
            <div class="secret-col-name">
              <input 
                v-model="secret.label" 
                class="secret-input-plain" 
                :placeholder="$t('editor.credential.label')" 
                @change="save" 
              />
            </div>
            
            <div class="secret-col-value">
              <div class="value-display" :class="{ 'is-masked': !revealedSecrets[secret.id] }">
                <span v-if="!revealedSecrets[secret.id]">••••••••••••</span>
                <span v-else>{{ decryptedSecrets[secret.id] || '' }}</span>
              </div>
            </div>

            <div class="secret-col-actions">
              <button @click="copySecret(secret)" class="row-btn" :title="$t('createVault.copy')">
                <Copy :size="14" />
              </button>
              <button @click="editSecret(secret)" class="row-btn" :title="$t('editor.credential.editSecretValue')">
                <Edit2 :size="14" />
              </button>
              <button @click="removeSecret(index)" class="row-btn danger" :title="$t('pageHeader.remove')">
                <X :size="14" />
              </button>
            </div>
          </div>
          
          <div v-if="blockData.secrets.length === 0" class="empty-state">
            {{ $t('editor.credential.noSecrets') }}
          </div>
        </div>
      </div>
    </div>

    <!-- Edit Modal -->
    <div v-if="showSecretModal" class="modal-backdrop">
      <div class="modal-card">
        <div class="modal-header">
          <h3>{{ $t('editor.credential.editSecretValue') }}</h3>
          <button @click="showSecretModal = false" class="close-btn"><X :size="16" /></button>
        </div>
        <div class="modal-body">
          <div class="input-group">
            <input 
              v-model="tempSecretValue" 
              :type="showSecretValue ? 'text' : 'password'"
              class="modal-input" 
              :placeholder="$t('editor.credential.enterSecretValue')"
              ref="secretInputRef"
            />
            <button @click="showSecretValue = !showSecretValue" class="toggle-visibility-btn">
              <Eye v-if="showSecretValue" :size="16" />
              <EyeOff v-else :size="16" />
            </button>
          </div>
        </div>
        <div class="modal-footer">
          <button @click="showSecretModal = false" class="btn-cancel">{{ $t('common.cancel') }}</button>
          <button @click="saveSecret" class="btn-save">{{ $t('common.save') }}</button>
        </div>
      </div>
    </div>

    <!-- Password Prompt -->
    <PasswordPrompt 
      :visible="showVerifyModal"
      :title="$t('editor.secret.authTitle')"
      mode="input"
      :hint="$t('editor.secret.authHint')"
      :error-message="verifyError"
      @confirm="onVerifyPassword"
      @cancel="showVerifyModal = false"
    />

  </node-view-wrapper>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick, watchEffect } from 'vue'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import { 
  LockKeyhole, Key, Eye, EyeOff, Plus, Copy, Edit2, X 
} from 'lucide-vue-next'
import { cryptoService } from '@/utils/crypto'
import { CredentialBlockData, createDefaultCredentialBlock } from '@/types/credentialBlock'
import { SecretItem } from '@/types/serviceBlock'
import { useVaultStore } from '@/stores/vault'
import PasswordPrompt from '@/components/features/settings/PasswordPrompt.vue'
import { useI18n } from 'vue-i18n'
import { cloneCredentialBlockData } from './block-clone'

const props = defineProps(nodeViewProps)
const { t } = useI18n()

const vaultStore = useVaultStore()

// State
const showSecretModal = ref(false)
const showVerifyModal = ref(false)
const verifyError = ref('')
const currentKey = ref<Uint8Array | null>(null)
const secretInputRef = ref<HTMLInputElement | null>(null)

// Data
const blockData = ref<CredentialBlockData>(createDefaultCredentialBlock())
const decryptedSecrets = ref<Record<string, string>>({})
const revealedSecrets = ref<Record<string, boolean>>({})

// Temp state
const tempSecret = ref<Partial<SecretItem>>({})
const tempSecretValue = ref('')
const showSecretValue = ref(false)
const editingSecret = ref(false)
const pendingCopySecret = ref<SecretItem | null>(null)
const pendingRevealSecret = ref<SecretItem | null>(null)
const pendingRevealAll = ref(false)

// Computed
const isUnlocked = computed(() => !!currentKey.value)
const allRevealed = computed(() => {
  if (blockData.value.secrets.length === 0) return false
  return blockData.value.secrets.every(s => revealedSecrets.value[s.id])
})

onMounted(() => {
  if (!props.node.attrs.id) {
    props.updateAttributes({ id: crypto.randomUUID() })
  }
})

watch(() => props.node.attrs.id, (newId) => {
  if (newId && vaultStore.state.isUnlocked) {
    tryUnlock()
  }
})

watch(() => vaultStore.state.isUnlocked, async (unlocked) => {
  if (unlocked) {
    await tryUnlock()
  } else {
    currentKey.value = null
    decryptedSecrets.value = {}
    revealedSecrets.value = {}
  }
}, { immediate: true })

watch(() => props.node.attrs.data, (newData) => {
  if (newData) {
     blockData.value = cloneCredentialBlockData(newData)
  }
}, { immediate: true })

async function tryUnlock() {
  if (!props.node.attrs.id) return
  
  try {
    const key = await vaultStore.getBlockKey(props.node.attrs.id)
    currentKey.value = key
    
    let changed = false
    for (const secret of blockData.value.secrets) {
        if (typeof secret.pendingValue !== 'undefined') {
          const encrypted = await cryptoService.encrypt(secret.pendingValue, key)
          secret.encrypted = {
            algorithm: 'XChaCha20-Poly1305',
            ...encrypted
          }
          decryptedSecrets.value[secret.id] = secret.pendingValue
          delete secret.pendingValue
          changed = true
        }
    }
    if (changed) save()
    
  } catch (e) {
    console.error('Failed to derive block key', e)
  }
}

function handleLockedClick() {
  if (!vaultStore.state.isUnlocked) {
    alert('Please unlock the vault first.')
  } else {
    tryUnlock()
  }
}

function save() {
  props.updateAttributes({ data: cloneCredentialBlockData(blockData.value) })
}

async function addSecret() {
  if (!currentKey.value) return
  
  const encrypted = await cryptoService.encrypt('', currentKey.value)
  const newSecret: SecretItem = {
    id: crypto.randomUUID(),
    kind: 'password',
    label: '',
    encrypted: {
      algorithm: 'XChaCha20-Poly1305',
      ...encrypted
    },
    security: { masked: false, copyable: true }
  }
  
  blockData.value.secrets.push(newSecret)
  decryptedSecrets.value[newSecret.id] = ''
  revealedSecrets.value[newSecret.id] = true
  save()
  
  // Auto edit new secret
  nextTick(() => {
     editSecret(newSecret)
  })
}

function editSecret(secret: SecretItem) {
  if (!currentKey.value) return
  
  editingSecret.value = true
  tempSecret.value = JSON.parse(JSON.stringify(secret))
  showSecretValue.value = false
  
  const openModal = (val: string) => {
    tempSecretValue.value = val
    showSecretModal.value = true
    nextTick(() => secretInputRef.value?.focus())
  }

  if (decryptedSecrets.value[secret.id]) {
    openModal(decryptedSecrets.value[secret.id])
  } else {
    cryptoService.decrypt(secret.encrypted, currentKey.value).then(val => {
      decryptedSecrets.value[secret.id] = val
      openModal(val)
    }).catch(() => {
      alert('Cannot decrypt secret.')
    })
  }
}

async function saveSecret() {
  if (!currentKey.value) return
  
  const secretId = tempSecret.value.id!
  const encrypted = await cryptoService.encrypt(tempSecretValue.value, currentKey.value)
  
  const newSecret: SecretItem = {
    id: secretId,
    kind: tempSecret.value.kind || 'password',
    label: tempSecret.value.label || 'Secret',
    encrypted: {
      algorithm: 'XChaCha20-Poly1305',
      ...encrypted
    },
    security: tempSecret.value.security || { masked: false, copyable: true }
  }

  const idx = blockData.value.secrets.findIndex(s => s.id === secretId)
  if (idx !== -1) {
      blockData.value.secrets[idx] = newSecret
  } else {
      // Fallback if not found (shouldn't happen for edit)
      blockData.value.secrets.push(newSecret)
  }
  
  decryptedSecrets.value[secretId] = tempSecretValue.value
  
  save()
  showSecretModal.value = false
}

function removeSecret(index: number) {
  // Direct remove without confirm for smoother flow, or minimal confirm
  blockData.value.secrets.splice(index, 1)
  save()
}

async function performReveal(secret: SecretItem) {
  if (!currentKey.value) return
  try {
    const val = await cryptoService.decrypt(secret.encrypted, currentKey.value)
    decryptedSecrets.value[secret.id] = val
    revealedSecrets.value[secret.id] = true
  } catch (e) {
    alert('Decryption failed')
  }
}

function hideSecret(id: string) {
  revealedSecrets.value[id] = false
}

async function toggleAllMask() {
  const targetState = !allRevealed.value
  if (targetState) {
      pendingRevealAll.value = true
      showVerifyModal.value = true
      verifyError.value = ''
  } else {
      blockData.value.secrets.forEach(secret => hideSecret(secret.id))
  }
}

function copySecret(secret: SecretItem) {
  pendingCopySecret.value = secret
  showVerifyModal.value = true
  verifyError.value = ''
}

async function onVerifyPassword(password: string) {
  const isValid = await vaultStore.verifyPassword(password)
  if (isValid) {
    if (pendingCopySecret.value) {
      await performCopy(pendingCopySecret.value)
      pendingCopySecret.value = null
    } else if (pendingRevealAll.value) {
      await Promise.all(blockData.value.secrets.map(secret => performReveal(secret)))
      pendingRevealAll.value = false
    }
    showVerifyModal.value = false
    verifyError.value = ''
  } else {
    verifyError.value = 'Invalid password'
  }
}

async function performCopy(secret: SecretItem) {
    let val = decryptedSecrets.value[secret.id]
    if (!val && currentKey.value) {
        try {
            val = await cryptoService.decrypt(secret.encrypted, currentKey.value)
            decryptedSecrets.value[secret.id] = val
        } catch (e) { return }
    }
    if (val) {
        navigator.clipboard.writeText(val)
    }
}
</script>

<style scoped>
.credential-block-wrapper {
  margin: 1rem 0;
  user-select: none;
}

.credential-card {
  border: 1px solid var(--tt-border-color, #e0e0e0);
  border-radius: 8px;
  background: var(--tt-bg-color, #fff);
  overflow: hidden;
  transition: all 0.2s ease;
  max-width: 600px;
}

.credential-block-wrapper.is-selected .credential-card {
  border-color: var(--app-border-strong);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

/* Locked State */
.locked-state {
  display: flex;
  align-items: center;
  padding: 12px 16px;
  background: var(--tt-gray-light-50, #fcfcfc);
  cursor: pointer;
  gap: 12px;
}

.locked-state:hover {
  background: var(--tt-gray-light-100, #f5f5f5);
}

.card-icon-wrapper {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  background: var(--tt-gray-light-200, #eee);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--tt-gray-light-600, #666);
}

.card-icon-wrapper.unlocked {
  background: var(--app-success-soft);
  color: var(--app-success);
}

.card-content {
  flex: 1;
}

.card-title {
  font-weight: 600;
  font-size: 14px;
  color: var(--tt-theme-text, #333);
}

.card-subtitle {
  font-size: 12px;
  color: var(--tt-gray-light-500, #888);
}

.status-badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  font-weight: 500;
}

.status-badge.locked {
  background: var(--tt-gray-light-200, #eee);
  color: var(--tt-gray-light-600, #666);
}

/* Unlocked State */
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--tt-border-color, #f0f0f0);
}

.header-main {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
}

.card-title-input {
  font-size: 15px;
  font-weight: 600;
  border: none;
  background: transparent;
  outline: none;
  color: var(--tt-theme-text, #333);
  width: 100%;
}

.header-actions {
  display: flex;
  gap: 4px;
}

.action-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 4px;
  color: var(--tt-gray-light-500, #666);
  cursor: pointer;
}

.action-btn:hover {
  background: var(--tt-gray-light-100, #f5f5f5);
  color: var(--tt-theme-text, #333);
}

.action-btn.primary {
  color: var(--app-text-primary);
  background: var(--app-surface-selected);
}

.action-btn.primary:hover {
  background: var(--app-surface-hover);
}

/* Secrets List */
.secrets-list {
  padding: 4px 0;
}

.secret-row {
  display: flex;
  align-items: center;
  padding: 8px 16px;
  gap: 12px;
  border-bottom: 1px solid var(--tt-border-color, #f9f9f9);
}

.secret-row:last-child {
  border-bottom: none;
}

.secret-col-name {
  width: 30%;
  min-width: 100px;
}

.secret-input-plain {
  width: 100%;
  border: none;
  background: transparent;
  font-size: 13px;
  color: var(--tt-gray-light-600, #555);
  outline: none;
}

.secret-col-value {
  flex: 1;
  overflow: hidden;
}

.value-display {
  font-family: monospace;
  font-size: 13px;
  color: var(--tt-theme-text, #333);
  background: var(--tt-gray-light-50, #fafafa);
  padding: 4px 8px;
  border-radius: 4px;
  width: fit-content;
  min-width: 100px;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.value-display.is-masked {
  color: var(--tt-gray-light-400, #bbb);
  background: transparent;
  letter-spacing: 2px;
}

.secret-col-actions {
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity 0.2s;
}

.secret-row:hover .secret-col-actions {
  opacity: 1;
}

.row-btn {
  padding: 4px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--tt-gray-light-400, #999);
  border-radius: 4px;
}

.row-btn:hover {
  background: var(--tt-gray-light-100, #f0f0f0);
  color: var(--tt-gray-light-600, #666);
}

.row-btn.danger:hover {
  background: #fee2e2;
  color: #ef4444;
}

.empty-state {
  padding: 16px;
  text-align: center;
  color: var(--tt-gray-light-400, #999);
  font-size: 13px;
}

/* Modal */
.modal-backdrop {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  background: rgba(0,0,0,0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  backdrop-filter: blur(2px);
}

.modal-card {
  background: var(--tt-bg-color, #fff);
  width: 360px;
  border-radius: 8px;
  box-shadow: 0 10px 25px rgba(0,0,0,0.1);
  overflow: hidden;
}

.modal-header {
  padding: 12px 16px;
  border-bottom: 1px solid var(--tt-border-color, #eee);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.close-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  color: #999;
}

.modal-body {
  padding: 20px 16px;
}

.input-group {
  display: flex;
  align-items: center;
  border: 1px solid var(--tt-border-color, #ddd);
  border-radius: 6px;
  padding: 0 8px;
}

.modal-input {
  flex: 1;
  border: none;
  padding: 8px 0;
  outline: none;
  font-size: 14px;
}

.toggle-visibility-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  color: #999;
  padding: 4px;
}

.modal-footer {
  padding: 12px 16px;
  background: var(--tt-gray-light-50, #f9f9f9);
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.btn-cancel {
  padding: 6px 12px;
  border: 1px solid var(--tt-border-color, #ddd);
  background: #fff;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
}

.btn-save {
  padding: 6px 16px;
  border: none;
  background: var(--tt-theme-text, #333);
  color: #fff;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
}
</style>
