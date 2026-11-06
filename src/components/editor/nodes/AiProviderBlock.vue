<template>
    <node-view-wrapper class="ai-provider-block-wrapper" :class="{ 'is-selected': selected }">
        <div class="ai-card" :class="{ 'is-unlocked': isDecrypted }">
            <!-- Locked State -->
            <div v-if="!vaultStore.state.isUnlocked || decryptionError" class="locked-state" @click="handleUnlock">
                <div class="card-icon-wrapper" :class="{ 'error': decryptionError }">
                    <AlertCircle v-if="decryptionError" :size="20" />
                    <Bot v-else :size="20" />
                </div>
                <div class="card-content">
                    <div class="card-title">
                        {{ decryptionError ? t('editor.aiProviderBlock.unlockFailed') : (blockData.meta.name || t('editor.aiProviderBlock.defaultName')) }}
                    </div>
                    <div class="card-subtitle">
                        {{ decryptionError ? t('editor.aiProviderBlock.unlockFailedHint') : t('editor.aiProviderBlock.clickToUnlock') }}
                    </div>
                </div>
                <div class="card-action">
                    <span class="status-badge" :class="decryptionError ? 'error' : 'locked'">
                        {{ decryptionError ? t('editor.aiProviderBlock.errorLabel') : t('editor.aiProviderBlock.lockedLabel') }}
                    </span>
                </div>
            </div>

            <!-- Unlocked State -->
            <div v-else class="unlocked-state">
                <!-- Header -->
                <div class="card-header">
                    <div class="header-main">
                        <div class="card-icon-wrapper unlocked">
                            <Bot :size="18" />
                        </div>
                        <input v-model="blockData.meta.name" class="card-title-input"
                            :placeholder="t('editor.aiProviderBlock.namePlaceholder')" @change="save" />
                    </div>
                    <div class="header-actions">
                        <button class="action-btn" @click="toggleReveal"
                            :title="showValues ? t('common.hide') : t('common.show')">
                            <EyeOff v-if="showValues" :size="16" />
                            <Eye v-else :size="16" />
                        </button>
                    </div>
                </div>

                <!-- Config Fields -->
                <div class="config-section">
                    <!-- Base URL -->
                    <div class="config-row">
                        <div class="config-label">
                            <Globe :size="14" />
                            <span>{{ t('editor.aiProviderBlock.baseUrl') }}</span>
                        </div>
                        <div class="config-value">
                            <input v-model="blockData.config.baseUrl" class="config-input"
                                :placeholder="t('editor.aiProviderBlock.baseUrlPlaceholder')" @change="save" />
                        </div>
                    </div>

                    <!-- API Key -->
                    <div class="config-row">
                        <div class="config-label">
                            <Key :size="14" />
                            <span>{{ t('editor.aiProviderBlock.apiKey') }}</span>
                        </div>
                        <div class="config-value">
                            <div v-if="!showValues" class="value-masked" @click="toggleReveal">
                                ••••••••••••••••
                            </div>
                            <input v-else :value="decryptedApiKey" type="password"
                                @input="updateApiKey(($event.target as HTMLInputElement).value)"
                                class="config-input secret" :placeholder="t('editor.aiProviderBlock.apiKeyPlaceholder')" />
                        </div>
                        <div class="config-actions">
                            <button class="row-btn" @click="copyApiKey" :title="t('common.copy')">
                                <Copy :size="14" />
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Models Section -->
                <div class="models-section">
                    <div class="models-header">
                        <div class="models-title">
                            <Layers :size="14" />
                            <span>{{ t('editor.aiProviderBlock.models') }}</span>
                        </div>
                        <button class="add-model-btn" @click="addModel">
                            <Plus :size="14" />
                            <span>{{ t('editor.aiProviderBlock.addModel') }}</span>
                        </button>
                    </div>
                    <div class="models-list">
                        <div v-for="(model, index) in blockData.config.models" :key="model.id" class="model-item">
                            <div class="model-checkbox" :class="{ 'checked': model.enabled }"
                                @click="toggleModel(model)">
                                <Check v-if="model.enabled" :size="12" />
                            </div>
                            <input v-model="model.name" class="model-input" :placeholder="t('editor.aiProviderBlock.modelNamePlaceholder')"
                                @change="save" />
                            <button class="remove-model-btn" @click="removeModel(index)" :title="t('common.remove')">
                                <X :size="14" />
                            </button>
                        </div>
                        <div v-if="blockData.config.models.length === 0" class="empty-models">
                            {{ t('editor.aiProviderBlock.emptyModels') }}
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Password Prompt -->
        <PasswordPrompt :visible="showVerifyModal" :title="t('editor.aiProviderBlock.verifyTitle')" mode="input"
            :hint="t('editor.aiProviderBlock.verifyHint')" :error-message="verifyError" @confirm="onVerifyPassword"
            @cancel="showVerifyModal = false" />
    </node-view-wrapper>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import {
    Bot, AlertCircle, Eye, EyeOff, Key, Globe, Copy,
    Layers, Plus, Check, X
} from 'lucide-vue-next'
import { cryptoService } from '@/utils/crypto'
import { AiProviderBlockData, AiModel, createDefaultAiProviderBlock } from '@/types/aiProviderBlock'
import { useVaultStore } from '@/stores/vault'
import PasswordPrompt from '@/components/features/settings/PasswordPrompt.vue'
import { cloneAiProviderBlockData } from './block-clone'

const props = defineProps(nodeViewProps)
const vaultStore = useVaultStore()
const { t } = useI18n()

// State
const isDecrypted = ref(false)
const decryptionError = ref(false)
const showValues = ref(false)
const showVerifyModal = ref(false)
const verifyError = ref('')
const decryptedApiKey = ref('')

// Data
const blockData = ref<AiProviderBlockData>(createDefaultAiProviderBlock())

onMounted(() => {
    if (props.node.attrs.data) {
        blockData.value = cloneAiProviderBlockData(props.node.attrs.data)
    }
    ensureId()

    // Auto-reveal for new blocks
    const isNew = !props.node.attrs.id
    if (isNew && vaultStore.state.isUnlocked) {
        toggleReveal()
    }
})

watch(() => vaultStore.state.isUnlocked, (unlocked) => {
    if (!unlocked) {
        showValues.value = false
        isDecrypted.value = false
        decryptedApiKey.value = ''
    }
})

function ensureId() {
    if (!props.node.attrs.id) {
        props.updateAttributes({ id: crypto.randomUUID() })
    }
}

function save() {
    props.updateAttributes({ data: cloneAiProviderBlockData(blockData.value) })
}

async function handleUnlock() {
    if (!vaultStore.state.isUnlocked) {
        showVerifyModal.value = true
    } else {
        toggleReveal()
    }
}

async function toggleReveal() {
    if (showValues.value) {
        showValues.value = false
        return
    }

    const needsDecryption = !decryptedApiKey.value && blockData.value.secrets.apiKey.encrypted.ciphertext

    if (needsDecryption) {
        if (!vaultStore.state.isUnlocked) {
            showVerifyModal.value = true
            return
        }

        try {
            const blockId = props.node.attrs.id
            const key = await vaultStore.getBlockKey(blockId)

            if (blockData.value.secrets.apiKey.encrypted.ciphertext) {
                decryptedApiKey.value = await cryptoService.decrypt(
                    blockData.value.secrets.apiKey.encrypted,
                    key
                )
            }
            isDecrypted.value = true
            showValues.value = true
            decryptionError.value = false
        } catch (e) {
            console.error(e)
            decryptionError.value = true
        }
    } else {
        showValues.value = true
    }
}

async function onVerifyPassword(password: string) {
    try {
        const success = await vaultStore.unlockVault(password)
        if (success) {
            showVerifyModal.value = false
            toggleReveal()
        } else {
            verifyError.value = '密码错误'
        }
    } catch (e) {
        verifyError.value = '验证失败'
    }
}

async function updateApiKey(value: string) {
    decryptedApiKey.value = value
    if (vaultStore.state.isUnlocked) {
        const blockId = props.node.attrs.id
        const key = await vaultStore.getBlockKey(blockId)
        const encrypted = await cryptoService.encrypt(value, key)
        blockData.value.secrets.apiKey.encrypted = {
            algorithm: 'XChaCha20-Poly1305',
            nonce: encrypted.nonce,
            ciphertext: encrypted.ciphertext
        }
        save()
    }
}

function copyApiKey() {
    if (decryptedApiKey.value) {
        navigator.clipboard.writeText(decryptedApiKey.value)
    }
}

function addModel() {
    const newModel: AiModel = {
        id: crypto.randomUUID(),
        name: '',
        enabled: true
    }
    blockData.value.config.models.push(newModel)
    save()
}

function removeModel(index: number) {
    blockData.value.config.models.splice(index, 1)
    save()
}

function toggleModel(model: AiModel) {
    model.enabled = !model.enabled
    save()
}
</script>

<style scoped>
.ai-provider-block-wrapper {
    margin: 1rem 0.25rem;
    user-select: none;
    display: inline-flex;
    width: calc(50% - 0.5rem);
    vertical-align: top;
    box-sizing: border-box;
    position: relative;
}

@media (max-width: 768px) {
    .ai-provider-block-wrapper {
        width: 100% !important;
        margin: 0.75rem 0;
    }
}

.ai-card {
    border: 1px solid var(--app-surface-subtle);
    border-radius: 12px;
    background: var(--app-surface);
    overflow: hidden;
    transition: all 0.2s ease;
    width: 100%;
    box-shadow: var(--app-shadow-card);
}

.ai-card:hover {
    box-shadow: var(--app-shadow-card);
}

.ai-provider-block-wrapper.is-selected .ai-card {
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
    background: var(--app-accent);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--app-surface);
    flex-shrink: 0;
}

.card-icon-wrapper.error {
    background: var(--app-danger);
}

.card-icon-wrapper.unlocked {
    background: var(--app-accent);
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

/* Config Section */
.config-section {
    padding: 4px 0;
}

.config-row {
    display: flex;
    align-items: center;
    padding: 10px 18px;
    gap: 12px;
    border-bottom: 1px solid var(--app-surface-hover);
    transition: background 0.15s ease;
}

.config-row:last-child {
    border-bottom: none;
}

.config-row:hover {
    background: var(--app-surface);
}

.config-row:focus-within {
    background: var(--app-accent-soft);
}

.config-label {
    width: 100px;
    font-size: 12px;
    color: var(--app-text-muted);
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
}

.config-value {
    flex: 1;
    overflow: hidden;
    min-width: 0;
}

.config-input {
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

.config-input::placeholder {
    color: var(--app-text-placeholder);
}

.config-input:hover {
    background: var(--app-surface-hover);
    border-bottom-color: var(--app-surface-subtle);
}

.config-input:focus {
    background: var(--app-accent-soft);
    border-bottom-color: var(--app-accent);
}

.config-input.secret:focus {
    background: var(--app-warning-soft);
    border-bottom-color: var(--app-warning);
}

.value-masked {
    font-family: 'SF Mono', 'Fira Code', 'Consolas', monospace;
    font-size: 13px;
    color: var(--app-text-placeholder);
    letter-spacing: 3px;
    padding: 6px 8px;
    cursor: pointer;
}

.value-masked:hover {
    color: var(--app-text-muted);
}

.config-actions {
    display: flex;
    gap: 2px;
    opacity: 0;
    transition: opacity 0.15s ease;
}

.config-row:hover .config-actions,
.config-row:focus-within .config-actions {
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

/* Models Section */
.models-section {
    border-top: 1px solid var(--app-surface-muted);
    padding: 12px 18px;
}

.models-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
}

.models-title {
    font-size: 12px;
    color: var(--app-text-muted);
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 6px;
}

.add-model-btn {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    border: 1px dashed var(--app-text-placeholder);
    background: transparent;
    border-radius: 6px;
    color: var(--app-text-secondary);
    font-size: 12px;
    cursor: pointer;
    transition: all 0.15s ease;
}

.add-model-btn:hover {
    border-color: var(--app-accent);
    color: var(--app-accent);
    background: var(--app-accent-soft);
}

.models-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.model-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    background: var(--app-surface-hover);
    border-radius: 6px;
    transition: all 0.15s ease;
}

.model-item:hover {
    background: var(--app-surface-muted);
}

.model-checkbox {
    width: 18px;
    height: 18px;
    border: 2px solid var(--app-text-placeholder);
    border-radius: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.15s ease;
    flex-shrink: 0;
}

.model-checkbox:hover {
    border-color: var(--app-accent);
}

.model-checkbox.checked {
    background: var(--app-accent);
    border-color: var(--app-accent);
    color: var(--app-surface);
}

.model-input {
    flex: 1;
    border: none;
    background: transparent;
    font-size: 13px;
    color: var(--app-text-primary);
    outline: none;
    font-family: 'SF Mono', 'Fira Code', 'Consolas', monospace;
    padding: 4px;
}

.model-input::placeholder {
    color: var(--app-text-placeholder);
}

.remove-model-btn {
    padding: 4px;
    border: none;
    background: transparent;
    cursor: pointer;
    color: var(--app-text-muted);
    border-radius: 4px;
    opacity: 0;
    transition: all 0.15s ease;
}

.model-item:hover .remove-model-btn {
    opacity: 1;
}

.remove-model-btn:hover {
    background: var(--app-danger-soft);
    color: var(--app-danger);
}

.empty-models {
    text-align: center;
    padding: 16px;
    color: var(--app-text-muted);
    font-size: 13px;
}
</style>
