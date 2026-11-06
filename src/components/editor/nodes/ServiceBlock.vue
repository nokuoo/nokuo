<template>
    <node-view-wrapper class="service-block-wrapper" :class="{ 'is-selected': selected }"
        :style="{ width: currentWidth || blockWidth }">
        <div class="service-card" :class="{ 'is-unlocked': isDecrypted }">
            <!-- Locked / Error State -->
            <div v-if="!vaultStore.state.isUnlocked || decryptionError" class="locked-state" @click="handleUnlock">
                <div class="card-icon-wrapper" :class="{ 'error': decryptionError }">
                    <ServerCrash v-if="decryptionError" :size="20" />
                    <Server v-else :size="20" />
                </div>
                <div class="card-content">
                    <div class="card-title">
                        {{ decryptionError ? $t('service.decryptionFailed') : (blockData.meta.name ||
                            $t('service.serviceName')) }}
                    </div>
                    <div class="card-subtitle">
                        {{ decryptionError ? $t('service.checkPassword') : $t('service.clickToUnlock') }}
                    </div>
                </div>
                <div class="card-action">
                    <span class="status-badge" :class="decryptionError ? 'error' : 'locked'">
                        {{ decryptionError ? $t('service.error') : $t('service.locked') }}
                    </span>
                </div>
            </div>

            <!-- Unlocked State -->
            <div v-else class="unlocked-state">
                <!-- Header -->
                <div class="card-header">
                    <div class="header-main">
                        <div class="card-icon-wrapper unlocked">
                            <Database v-if="blockData.meta.category === 'database'" :size="18" />
                            <Cloud v-else-if="blockData.meta.category === 'cloud'" :size="18" />
                            <Server v-else :size="18" />
                        </div>
                        <input v-model="blockData.meta.name" class="card-title-input"
                            :placeholder="$t('service.serviceName')" @change="save" />
                        <span class="category-badge">{{ blockData.meta.category }}</span>
                    </div>
                    <div class="header-actions">
                        <button class="action-btn" @click="toggleShowAll"
                            :title="showAllValues ? $t('service.maskInfo') : $t('service.showInfo')">
                            <EyeOff v-if="showAllValues" :size="16" />
                            <Eye v-else :size="16" />
                        </button>
                    </div>
                </div>

                <!-- Fields List -->
                <div class="fields-list">
                    <!-- Standard Fields -->
                    <div v-for="field in visibleFields" :key="field.id" class="field-row">
                        <div class="field-label">{{ field.label }}</div>
                        <div class="field-value-container">
                            <div v-if="!showAllValues" class="value-masked">••••••••</div>
                            <input v-else v-model="field.value" class="field-input" @change="save" />
                        </div>
                        <div class="field-actions">
                            <button class="row-btn" @click="copyText(field.value)" :title="$t('service.copy')">
                                <Copy :size="14" />
                            </button>
                        </div>
                    </div>

                    <!-- Secrets -->
                    <div v-for="secret in visibleSecrets" :key="secret.id" class="field-row">
                        <div class="field-label">{{ secret.label }}</div>
                        <div class="field-value-container">
                            <div v-if="!showAllValues" class="value-masked">••••••••</div>
                            <input v-else :value="decryptedSecrets[secret.id] || ''"
                                @input="updateSecretValue(secret.id, ($event.target as HTMLInputElement).value)"
                                class="field-input secret" :placeholder="$t('service.empty')" />
                        </div>
                        <div class="field-actions">
                            <button class="row-btn" @click="copySecret(secret)" :title="$t('service.copySecret')">
                                <Copy :size="14" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Resize Handle -->
        <div class="resize-handle" @mousedown.stop="startResize"></div>

        <!-- Password Prompt -->
        <PasswordPrompt :visible="showVerifyModal" :title="$t('service.authTitle')" mode="input"
            :hint="$t('service.authHint')" :error-message="verifyError" @confirm="onVerifyPassword"
            @cancel="showVerifyModal = false" />

    </node-view-wrapper>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import {
    Server, Database, Cloud, ServerCrash, Eye, EyeOff, Copy
} from 'lucide-vue-next'
import { cryptoService } from '@/utils/crypto'
import { ServiceBlockData, createDefaultServiceBlock, SecretItem } from '@/types/serviceBlock'
import { useVaultStore } from '@/stores/vault'
import PasswordPrompt from '@/components/features/settings/PasswordPrompt.vue'
import { useI18n } from 'vue-i18n'
import { cloneServiceBlockData } from './block-clone'

const { t } = useI18n()
const props = defineProps(nodeViewProps)

const vaultStore = useVaultStore()

// State
const isDecrypted = ref(false)
const decryptionError = ref(false)
const showAllValues = ref(false)
const showVerifyModal = ref(false)
const verifyError = ref('')
const pendingAction = ref<'reveal' | 'copy' | null>(null)
const pendingSecret = ref<SecretItem | null>(null)
const saveTimer = ref<NodeJS.Timeout | null>(null)

// Data
const blockData = ref<ServiceBlockData>(createDefaultServiceBlock())
const decryptedSecrets = ref<Record<string, string>>({})

// Computed
const visibleFields = computed(() => {
    // Simple filter for demo, or show all if needed
    return blockData.value.fields
})

const visibleSecrets = computed(() => {
    return blockData.value.secrets
})

const blockWidth = computed(() => {
    return props.node.attrs.width || undefined
})

// Resize Logic
const resizing = ref(false)
const startX = ref(0)
const startWidth = ref(0)
const currentWidth = ref<string | undefined>(undefined)

function startResize(e: MouseEvent) {
    resizing.value = true
    startX.value = e.clientX
    // Get current width from element or props
    const el = (e.target as HTMLElement).closest('.service-block-wrapper') as HTMLElement
    if (el) {
        startWidth.value = el.offsetWidth
    }

    document.addEventListener('mousemove', handleResizeMove)
    document.addEventListener('mouseup', stopResize)
    e.preventDefault() // Prevent text selection
}

function handleResizeMove(e: MouseEvent) {
    if (!resizing.value) return
    const diff = e.clientX - startX.value
    const newWidth = Math.max(200, startWidth.value + diff) // Min width 200px
    currentWidth.value = `${newWidth}px`
}

function stopResize() {
    if (!resizing.value) return
    resizing.value = false
    document.removeEventListener('mousemove', handleResizeMove)
    document.removeEventListener('mouseup', stopResize)

    if (currentWidth.value) {
        props.updateAttributes({ width: currentWidth.value })
        currentWidth.value = undefined
    }
}

onMounted(() => {
    if (props.node.attrs.data) {
        blockData.value = cloneServiceBlockData(props.node.attrs.data)
    }

    const isNew = !props.node.attrs.id
    ensureId()

    // Auto-reveal only if it's a new block and unlocked
    if (isNew && vaultStore.state.isUnlocked) {
        toggleShowAll()
    }
})

onUnmounted(() => {
    if (saveTimer.value) clearTimeout(saveTimer.value)
})

watch(() => vaultStore.state.isUnlocked, (unlocked) => {
    if (!unlocked) {
        showAllValues.value = false
        isDecrypted.value = false
        decryptedSecrets.value = {}
    }
})

function ensureId() {
    if (!props.node.attrs.id) {
        props.updateAttributes({ id: crypto.randomUUID() })
    }
}

function save() {
    props.updateAttributes({ data: cloneServiceBlockData(blockData.value) })
}

// Actions
async function handleUnlock() {
    if (!vaultStore.state.isUnlocked) {
        showVerifyModal.value = true
        pendingAction.value = 'reveal'
    } else {
        toggleShowAll()
    }
}

async function toggleShowAll() {
    if (showAllValues.value) {
        showAllValues.value = false
        return
    }

    const needsDecryption = blockData.value.secrets.some(s => !decryptedSecrets.value[s.id])

    if (needsDecryption) {
        if (!vaultStore.state.isUnlocked) {
            showVerifyModal.value = true
            pendingAction.value = 'reveal'
            return
        }

        try {
            const blockId = props.node.attrs.id
            const key = await vaultStore.getBlockKey(blockId)

            for (const secret of blockData.value.secrets) {
                if (!decryptedSecrets.value[secret.id]) {
                    if (typeof secret.pendingValue !== 'undefined') {
                        const encrypted = await cryptoService.encrypt(secret.pendingValue, key)
                        secret.encrypted = {
                            algorithm: 'XChaCha20-Poly1305',
                            ...encrypted
                        }
                        decryptedSecrets.value[secret.id] = secret.pendingValue
                        delete secret.pendingValue
                        save()
                    } else {
                        const val = await cryptoService.decrypt(secret.encrypted, key)
                        decryptedSecrets.value[secret.id] = val
                    }
                }
            }
            isDecrypted.value = true
            showAllValues.value = true
            decryptionError.value = false
        } catch (e) {
            console.error(e)
            decryptionError.value = true
        }
    } else {
        showAllValues.value = true
    }
}

async function onVerifyPassword(password: string) {
    try {
        const success = await vaultStore.unlockVault(password)
        if (success) {
            showVerifyModal.value = false
            if (pendingAction.value === 'reveal') {
                toggleShowAll()
            } else if (pendingAction.value === 'copy' && pendingSecret.value) {
                await decryptAndCopy(pendingSecret.value)
            }
        } else {
            verifyError.value = t('service.invalidPassword')
        }
    } catch (e) {
        verifyError.value = t('service.verifyFailed')
    }
}

async function updateSecretValue(id: string, value: string) {
    decryptedSecrets.value[id] = value
    if (vaultStore.state.isUnlocked) {
        const blockId = props.node.attrs.id
        const key = await vaultStore.getBlockKey(blockId)
        const secret = blockData.value.secrets.find(s => s.id === id)
        if (secret) {
            const encrypted = await cryptoService.encrypt(value, key)
            secret.encrypted = {
                algorithm: 'XChaCha20-Poly1305',
                nonce: encrypted.nonce,
                ciphertext: encrypted.ciphertext
            }
            save()
        }
    }
}

function copyText(text: string) {
    if (!text) return
    navigator.clipboard.writeText(text)
}

async function copySecret(secret: SecretItem) {
    if (decryptedSecrets.value[secret.id]) {
        navigator.clipboard.writeText(decryptedSecrets.value[secret.id])
        return
    }

    pendingSecret.value = secret
    pendingAction.value = 'copy'

    if (!vaultStore.state.isUnlocked) {
        showVerifyModal.value = true
    } else {
        decryptAndCopy(secret)
    }
}

async function decryptAndCopy(secret: SecretItem) {
    try {
        const blockId = props.node.attrs.id
        const key = await vaultStore.getBlockKey(blockId)
        const val = await cryptoService.decrypt(secret.encrypted, key)
        decryptedSecrets.value[secret.id] = val
        navigator.clipboard.writeText(val)
    } catch (e) {
        console.error('Copy failed', e)
    }
}
</script>

<style scoped>
/* Wrapper */
.service-block-wrapper {
    margin: 1rem 0.25rem;
    user-select: none;
    display: inline-flex;
    width: calc(50% - 0.5rem);
    vertical-align: top;
    box-sizing: border-box;
    position: relative;
}

.service-block-wrapper:hover .resize-handle {
    opacity: 1;
}

.resize-handle {
    position: absolute;
    right: -4px;
    top: 10%;
    bottom: 10%;
    width: 8px;
    cursor: col-resize;
    z-index: 20;
    opacity: 0;
    transition: all 0.2s;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
}

.resize-handle::after {
    content: "";
    width: 3px;
    height: 32px;
    background-color: var(--app-text-placeholder);
    border-radius: 2px;
    display: block;
}

.resize-handle:hover {
    opacity: 1;
}

.resize-handle:hover::after {
    background-color: var(--app-accent);
}

@media (max-width: 768px) {
    .service-block-wrapper {
        width: 100% !important;
        margin: 0.75rem 0;
    }

    .resize-handle {
        display: none;
    }
}

/* Card Container */
.service-card {
    border: 1px solid var(--app-surface-subtle);
    border-radius: 12px;
    background: var(--app-surface);
    overflow: hidden;
    transition: all 0.2s ease;
    width: 100%;
    box-shadow: var(--app-shadow-card);
}

.service-card:hover {
    box-shadow: var(--app-shadow-card);
}

.service-block-wrapper.is-selected .service-card {
    border-color: var(--app-accent);
    box-shadow: 0 0 0 2px var(--app-focus-ring);
}

/* Locked State */
.locked-state {
    display: flex;
    align-items: center;
    padding: 16px 20px;
    background: var(--app-surface-hover);
    cursor: pointer;
    gap: 14px;
}

.locked-state:hover {
    background: var(--app-surface-muted);
}

.card-icon-wrapper {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    background: var(--app-surface-subtle);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--app-text-secondary);
    flex-shrink: 0;
}

.card-icon-wrapper.error {
    background: var(--app-danger-soft);
    color: var(--app-danger);
}

.card-icon-wrapper.unlocked {
    background: var(--app-accent-soft);
    color: var(--app-accent);
}

.card-content {
    flex: 1;
    min-width: 0;
}

.card-title {
    font-weight: 600;
    font-size: 14px;
    color: var(--app-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.card-subtitle {
    font-size: 12px;
    color: var(--app-text-muted);
    margin-top: 2px;
}

.status-badge {
    font-size: 11px;
    padding: 4px 10px;
    border-radius: 6px;
    font-weight: 500;
    flex-shrink: 0;
}

.status-badge.locked {
    background: var(--app-surface-muted);
    color: var(--app-text-secondary);
}

.status-badge.error {
    background: var(--app-danger-soft);
    color: var(--app-danger);
}

/* Header */
.card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px;
    border-bottom: 1px solid var(--app-surface-muted);
    background: var(--app-surface);
}

.header-main {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 1;
    min-width: 0;
}

.card-title-input {
    font-size: 15px;
    font-weight: 600;
    border: none;
    border-bottom: 1px solid transparent;
    background: transparent;
    outline: none;
    color: var(--app-text-primary);
    width: 100%;
    padding: 6px 4px;
    border-radius: 6px 6px 0 0;
    transition: all 0.15s ease;
}

.card-title-input::placeholder {
    color: var(--app-text-muted);
}

.card-title-input:hover {
    background: var(--app-surface-hover);
    border-bottom-color: var(--app-surface-subtle);
}

.card-title-input:focus {
    background: var(--app-accent-soft);
    border-bottom-color: var(--app-accent);
}

.category-badge {
    font-size: 10px;
    padding: 3px 8px;
    background: var(--app-surface-muted);
    color: var(--app-text-secondary);
    border-radius: 4px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    font-weight: 600;
    flex-shrink: 0;
}

.header-actions {
    display: flex;
    gap: 4px;
    margin-left: 8px;
}

.action-btn {
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none;
    background: transparent;
    border-radius: 6px;
    color: var(--app-text-muted);
    cursor: pointer;
    transition: all 0.15s ease;
}

.action-btn:hover {
    background: var(--app-surface-muted);
    color: var(--app-text-secondary);
}

/* Fields List */
.fields-list {
    padding: 6px 0;
}

.field-row {
    display: flex;
    align-items: center;
    padding: 10px 18px;
    gap: 12px;
    border-bottom: 1px solid var(--app-surface-hover);
    transition: background 0.15s ease;
}

.field-row:last-child {
    border-bottom: none;
}

.field-row:hover {
    background: var(--app-surface);
}

.field-row:focus-within {
    background: var(--app-accent-soft);
}

.field-label {
    width: 100px;
    font-size: 12px;
    color: var(--app-text-muted);
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.3px;
    flex-shrink: 0;
}

.field-value-container {
    flex: 1;
    overflow: hidden;
    min-width: 0;
}

.field-input {
    width: 100%;
    border: none;
    border-bottom: 1px solid transparent;
    background: transparent;
    font-size: 13px;
    color: var(--app-text-primary);
    outline: none;
    font-family: 'SF Mono', 'Fira Code', 'Consolas', monospace;
    padding: 6px 8px;
    border-radius: 6px 6px 0 0;
    transition: all 0.15s ease;
}

.field-input::placeholder {
    color: var(--app-text-placeholder);
}

.field-input:hover {
    background: var(--app-surface-hover);
    border-bottom-color: var(--app-surface-subtle);
}

.field-input:focus {
    background: var(--app-accent-soft);
    border-bottom-color: var(--app-accent);
}

.field-input.secret:focus {
    background: var(--app-warning-soft);
    border-bottom-color: var(--app-warning);
}

.value-masked {
    font-family: 'SF Mono', 'Fira Code', 'Consolas', monospace;
    font-size: 13px;
    color: var(--app-text-placeholder);
    letter-spacing: 3px;
    padding: 6px 8px;
}

.field-actions {
    display: flex;
    gap: 2px;
    opacity: 0;
    transition: opacity 0.15s ease;
}

.field-row:hover .field-actions,
.field-row:focus-within .field-actions {
    opacity: 1;
}

.row-btn {
    padding: 6px;
    border: none;
    background: transparent;
    cursor: pointer;
    color: var(--app-text-muted);
    border-radius: 6px;
    transition: all 0.15s ease;
}

.row-btn:hover {
    background: var(--app-surface-subtle);
    color: var(--app-text-secondary);
}
</style>
