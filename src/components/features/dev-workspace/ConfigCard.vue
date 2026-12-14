<template>
  <div
    class="config-card"
    :class="{
      'is-menu-open': showCopyMenu || showActionMenu,
      'is-list': layout === 'list',
      'is-readonly': readonly,
      'is-disabled': item.status === 'disabled',
      'is-referenced': aiReferenceIds.includes(item.id),
    }"
    role="button"
    tabindex="0"
    @click="emit('open-detail', item)"
    @keydown.enter.self.prevent="emit('open-detail', item)"
    @keydown.space.self.prevent="emit('open-detail', item)"
  >
    <!-- =============== Grid layout =============== -->
    <template v-if="layout !== 'list'">
      <div class="card-top">
        <div class="card-identity">
          <span class="card-icon-shell">
            <component :is="iconComponent" :size="14" />
          </span>
          <span class="card-type-badge">{{ typeLabel }}</span>
          <span v-if="itemHasNotes" class="card-notes-badge" :title="t('devWorkspace.configCard.notesBadge')">
            <FileText :size="12" />
          </span>
        </div>
        <button class="card-ai-btn" type="button" :title="t('aiAssistant.askAiButtonTitle')" :aria-label="t('aiAssistant.askAiMenu')" @click.stop="askAiFromMenu($event.shiftKey)">
          <Sparkles :size="13" />
          <span>{{ t('aiAssistant.askAiMenu') }}</span>
        </button>
        <div v-if="!readonly" ref="actionMenuRef" class="card-more-wrapper">
          <button class="card-more-btn" type="button" :aria-expanded="showActionMenu" :title="t('devWorkspace.configCard.actions.moreActions')" @click.stop="showActionMenu = !showActionMenu">
            <MoreHorizontal :size="15" />
          </button>
          <div v-if="showActionMenu" class="action-dropdown">
            <button v-if="firstOpenField" class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.open')" @click.stop="openPrimaryLink">
              <Globe :size="14" />{{ t('devWorkspace.configCard.actions.open') }}
            </button>
            <button class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.copy')" @click.stop="handlePrimaryCopy">
              <Copy :size="14" />{{ t('devWorkspace.configCard.actions.copy') }}
            </button>
            <button v-if="canTestConnection" class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.checkConnectivity')" :disabled="testingConnection" @click.stop="testConnectionFromMenu">
              <LoaderCircle v-if="testingConnection" :size="14" class="is-spinning" />
              <Wifi v-else :size="14" />{{ t('devWorkspace.configCard.actions.checkConnectivity') }}
            </button>
            <button v-if="canConnectSsh" class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.connectSsh')" @click.stop="connectSshFromMenu">
              <Terminal :size="14" />{{ t('devWorkspace.configCard.actions.connectSsh') }}
            </button>
            <button v-if="hasSensitiveFields" class="dropdown-item" type="button" :title="showPlainText ? t('devWorkspace.configCard.actions.hidePlainText') : t('devWorkspace.configCard.actions.showPlainText')" @click.stop="togglePlainTextFromMenu">
              <component :is="showPlainText ? EyeOff : Eye" :size="14" />{{ showPlainText ? t('devWorkspace.configCard.actions.hidePlainText') : t('devWorkspace.configCard.actions.showPlainText') }}
            </button>
            <button class="dropdown-item" type="button" :title="t('aiAssistant.askAiMenu')" @click.stop="askAiFromMenu(false)">
              <Sparkles :size="14" />{{ t('aiAssistant.askAiMenu') }}
            </button>
            <button class="dropdown-item" type="button" :title="t('aiAssistant.addRefMenu')" @click.stop="askAiFromMenu(true)">
              <AtSign :size="14" />{{ t('aiAssistant.addRefMenu') }}
            </button>
            <button class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.editConfig')" @click.stop="editFromMenu">
              <Pencil :size="14" />{{ t('devWorkspace.configCard.actions.editConfig') }}
            </button>
            <button class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.cloneConfig')" @click.stop="emitAction('clone')">
              <CopyPlus :size="14" />{{ t('devWorkspace.configCard.actions.cloneConfig') }}
            </button>
            <button class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.moveToOtherProject')" @click.stop="emitAction('move')">
              <FolderInput :size="14" />{{ t('devWorkspace.configCard.actions.moveToOtherProject') }}
            </button>
            <button v-if="showShareToTeam" class="dropdown-item" type="button" :title="t('team.shareTitle')" @click.stop="shareToTeamFromMenu">
              <UsersRound :size="14" />{{ t('team.shareTitle') }}
            </button>
            <button class="dropdown-item" type="button" :title="item.status === 'disabled' ? t('devWorkspace.configCard.actions.enableConfig') : t('devWorkspace.configCard.actions.disableConfig')" @click.stop="emitAction('toggle-status')">
              <Power :size="14" />{{ item.status === 'disabled' ? t('devWorkspace.configCard.actions.enableConfig') : t('devWorkspace.configCard.actions.disableConfig') }}
            </button>
            <button v-if="supportsRotation" class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.markAsRotated')" @click.stop="emitAction('rotate')">
              <RefreshCcw :size="14" />{{ t('devWorkspace.configCard.actions.markAsRotated') }}
            </button>
            <button class="dropdown-item danger" type="button" :title="t('devWorkspace.configCard.actions.deleteConfig')" @click.stop="emitAction('delete')">
              <Trash2 :size="14" />{{ t('devWorkspace.configCard.actions.deleteConfig') }}
            </button>
          </div>
        </div>
      </div>

      <div class="card-heading">
        <h3 class="card-name" :title="item.name">{{ item.name }}</h3>
        <span class="meta-time" :title="activityLabel + ' ' + updatedAtText">{{ activityLabel }} {{ updatedAtText }}</span>
      </div>

      <div class="card-fields">
        <div v-for="field in summaryFields" :key="field.key" class="card-field-row">
          <span class="field-label" :title="field.label">{{ field.label }}</span>
          <button
            v-if="field.openValue"
            class="field-value is-link"
            :class="{ monospace: field.monospace }"
            type="button"
            @click.stop="openLink(field.openValue)"
          >
            {{ displayFieldValue(field) }}
          </button>
          <span v-else class="field-value" :class="{ monospace: field.monospace }">
            {{ displayFieldValue(field) }}
          </span>
          <button v-if="field.copyValue" class="field-copy-btn" type="button"
            :title="t('devWorkspace.configCard.tooltips.copyField', { label: field.label })"
            :aria-label="t('devWorkspace.configCard.tooltips.copyField', { label: field.label })"
            @click.stop="copyField(field.label, field.copyValue)">
            <Copy :size="12" />
          </button>
        </div>
      </div>

      <div class="card-meta">
        <div class="card-meta-badges">
          <span class="meta-env">{{ environmentLabel }}</span>
          <span v-if="showStatusBadge" class="meta-status" :class="`is-${item.status}`">{{ statusLabel }}</span>
          <span v-if="expiryLabel" class="meta-expiry" :class="{ warning: item.status === 'expiring' || item.status === 'expired' }">{{ expiryLabel }}</span>
          <span v-if="rotationLabel" class="meta-expiry" :class="{ warning: item.status === 'rotation-due' }">{{ rotationLabel }}</span>
        </div>
        <div v-if="copyFormats.length > 1" ref="copyMenuRef" class="card-copy-menu">
          <button class="card-copy-trigger" type="button" :aria-expanded="showCopyMenu" :title="t('devWorkspace.configCard.actions.copyAs')" @click.stop="showCopyMenu = !showCopyMenu">
            <Copy :size="12" class="copy-leading-icon" />
            <span>{{ primaryCopyLabel }}</span>
            <ChevronDown :size="11" class="copy-chevron" :class="{ 'is-open': showCopyMenu }" />
          </button>
          <div v-if="showCopyMenu" class="copy-dropdown copy-dropdown--up">
            <button v-for="format in copyFormats" :key="format.id" class="dropdown-item" :class="{ 'is-disabled': !!format.disabledReason }" type="button" :disabled="!!format.disabledReason" :title="format.disabledReason || format.label" @click.stop="copyAsFormat(format.id)">
              {{ format.label }}
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- =============== List layout =============== -->
    <template v-else>
      <div class="list-card-row">
        <div class="list-card-left">
          <div class="list-card-top">
            <span class="card-icon-shell">
              <component :is="iconComponent" :size="14" />
            </span>
            <span class="card-type-badge">{{ typeLabel }}</span>
            <h3 class="list-card-name" :title="item.name">{{ item.name }}</h3>
            <span v-if="itemHasNotes" class="card-notes-badge" :title="t('devWorkspace.configCard.notesBadge')">
              <FileText :size="12" />
            </span>
          </div>

          <div class="list-card-fields">
            <span v-for="(field, index) in summaryFields" :key="field.key" class="list-field">
              <span v-if="index > 0" class="list-field-sep">·</span>
              <span class="list-field-label">{{ field.label }}</span>
              <button v-if="field.openValue" class="list-field-value is-link" :class="{ monospace: field.monospace }" type="button" @click.stop="openLink(field.openValue)">
                {{ displayFieldValue(field) }}
              </button>
              <span v-else class="list-field-value" :class="{ monospace: field.monospace }">
                {{ displayFieldValue(field) }}
              </span>
              <button v-if="field.copyValue" class="field-copy-btn" type="button"
                :title="t('devWorkspace.configCard.tooltips.copyField', { label: field.label })"
                :aria-label="t('devWorkspace.configCard.tooltips.copyField', { label: field.label })"
                @click.stop="copyField(field.label, field.copyValue)"><Copy :size="12" /></button>
            </span>
          </div>

          <div class="list-card-meta-row">
            <div class="card-meta-badges">
              <span class="meta-env">{{ environmentLabel }}</span>
              <span v-if="showStatusBadge" class="meta-status" :class="`is-${item.status}`">{{ statusLabel }}</span>
              <span v-if="expiryLabel" class="meta-expiry" :class="{ warning: item.status === 'expiring' || item.status === 'expired' }">{{ expiryLabel }}</span>
              <span v-if="rotationLabel" class="meta-expiry" :class="{ warning: item.status === 'rotation-due' }">{{ rotationLabel }}</span>
            </div>
            <span class="meta-time">{{ activityLabel }} {{ updatedAtText }}</span>
          </div>
        </div>

        <div class="list-card-actions">
          <div ref="copyMenuRef" class="card-copy-menu">
            <button class="card-copy-trigger" type="button" :aria-expanded="showCopyMenu" :title="t('devWorkspace.configCard.actions.copyAs')" @click.stop="handlePrimaryCopy">
              <Copy :size="12" class="copy-leading-icon" />
              <span>{{ primaryCopyLabel }}</span>
              <ChevronDown v-if="copyFormats.length > 1" :size="11" class="copy-chevron" :class="{ 'is-open': showCopyMenu }" />
            </button>
            <div v-if="showCopyMenu && copyFormats.length > 1" class="copy-dropdown copy-dropdown--right">
              <button v-for="format in copyFormats" :key="format.id" class="dropdown-item" :class="{ 'is-disabled': !!format.disabledReason }" type="button" :disabled="!!format.disabledReason" :title="format.disabledReason || format.label" @click.stop="copyAsFormat(format.id)">
                {{ format.label }}
              </button>
            </div>
          </div>
          <button class="card-ai-btn" type="button" :title="t('aiAssistant.askAiButtonTitle')" :aria-label="t('aiAssistant.askAiMenu')" @click.stop="askAiFromMenu($event.shiftKey)">
            <Sparkles :size="13" />
            <span>{{ t('aiAssistant.askAiMenu') }}</span>
          </button>
          <div v-if="!readonly" ref="actionMenuRef" class="card-more-wrapper">
            <button class="card-more-btn" type="button" :aria-expanded="showActionMenu" :title="t('devWorkspace.configCard.actions.moreActions')" @click.stop="showActionMenu = !showActionMenu">
              <MoreHorizontal :size="15" />
            </button>
            <div v-if="showActionMenu" class="action-dropdown">
              <button v-if="firstOpenField" class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.open')" @click.stop="openPrimaryLink">
                <Globe :size="14" />{{ t('devWorkspace.configCard.actions.open') }}
              </button>
              <button class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.copy')" @click.stop="handlePrimaryCopy">
                <Copy :size="14" />{{ t('devWorkspace.configCard.actions.copy') }}
              </button>
              <button v-if="canTestConnection" class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.checkConnectivity')" :disabled="testingConnection" @click.stop="testConnectionFromMenu">
                <LoaderCircle v-if="testingConnection" :size="14" class="is-spinning" />
                <Wifi v-else :size="14" />{{ t('devWorkspace.configCard.actions.checkConnectivity') }}
              </button>
              <button v-if="canConnectSsh" class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.connectSsh')" @click.stop="connectSshFromMenu">
                <Terminal :size="14" />{{ t('devWorkspace.configCard.actions.connectSsh') }}
              </button>
              <button v-if="hasSensitiveFields" class="dropdown-item" type="button" :title="showPlainText ? t('devWorkspace.configCard.actions.hidePlainText') : t('devWorkspace.configCard.actions.showPlainText')" @click.stop="togglePlainTextFromMenu">
                <component :is="showPlainText ? EyeOff : Eye" :size="14" />{{ showPlainText ? t('devWorkspace.configCard.actions.hidePlainText') : t('devWorkspace.configCard.actions.showPlainText') }}
              </button>
              <button class="dropdown-item" type="button" :title="t('aiAssistant.askAiMenu')" @click.stop="askAiFromMenu(false)">
                <Sparkles :size="14" />{{ t('aiAssistant.askAiMenu') }}
              </button>
              <button class="dropdown-item" type="button" :title="t('aiAssistant.addRefMenu')" @click.stop="askAiFromMenu(true)">
                <AtSign :size="14" />{{ t('aiAssistant.addRefMenu') }}
              </button>
              <button class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.editConfig')" @click.stop="editFromMenu">
                <Pencil :size="14" />{{ t('devWorkspace.configCard.actions.editConfig') }}
              </button>
              <button class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.cloneConfig')" @click.stop="emitAction('clone')">
                <CopyPlus :size="14" />{{ t('devWorkspace.configCard.actions.cloneConfig') }}
              </button>
              <button class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.moveToOtherProject')" @click.stop="emitAction('move')">
                <FolderInput :size="14" />{{ t('devWorkspace.configCard.actions.moveToOtherProject') }}
              </button>
              <button v-if="showShareToTeam" class="dropdown-item" type="button" :title="t('team.shareTitle')" @click.stop="shareToTeamFromMenu">
                <UsersRound :size="14" />{{ t('team.shareTitle') }}
              </button>
              <button class="dropdown-item" type="button" :title="item.status === 'disabled' ? t('devWorkspace.configCard.actions.enableConfig') : t('devWorkspace.configCard.actions.disableConfig')" @click.stop="emitAction('toggle-status')">
                <Power :size="14" />{{ item.status === 'disabled' ? t('devWorkspace.configCard.actions.enableConfig') : t('devWorkspace.configCard.actions.disableConfig') }}
              </button>
              <button v-if="supportsRotation" class="dropdown-item" type="button" :title="t('devWorkspace.configCard.actions.markAsRotated')" @click.stop="emitAction('rotate')">
                <RefreshCcw :size="14" />{{ t('devWorkspace.configCard.actions.markAsRotated') }}
              </button>
              <button class="dropdown-item danger" type="button" :title="t('devWorkspace.configCard.actions.deleteConfig')" @click.stop="emitAction('delete')">
                <Trash2 :size="14" />{{ t('devWorkspace.configCard.actions.deleteConfig') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch, onUnmounted, type Component, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Database, Server, KeyRound, Bot, Copy, Trash2, Pencil, Eye, EyeOff, Globe, LayoutPanelTop, UserRound, Puzzle, GitBranch, ChevronDown, CopyPlus, FolderInput, Power, Wifi, LoaderCircle, MoreHorizontal, RefreshCcw, FileText, Terminal, UsersRound, Sparkles, AtSign } from 'lucide-vue-next'
import { notificationService } from '@/services/notification-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { host } from '@/platform/host'
import type { ConfigItem } from '@/stores/devWorkspace'
import { getProviderOption } from './platformConfig'
import { getConfigLastActivityAt, getConfigTypeLabel, hasNotes, readItemValue } from './devWorkspaceSchema'
import { clipboardService } from '@/services/clipboard-service'
import { getExportFormats } from './config-export-formatters'
import { getConfigTemplate, isSensitiveTemplateField, isTemplateFieldVisible, type ConfigCategoryId, type TemplateFieldDefinition } from './templates'

const aiReferenceIds = inject<Readonly<Ref<string[]>>>('workspaceAiReferenceIds', ref([]))

const props = withDefaults(defineProps<{
    item: ConfigItem
    layout?: 'grid' | 'list'
    readonly?: boolean
    defaultExpanded?: boolean
    showShareToTeam?: boolean
    showRelatedDocs?: boolean
    lastUsedAt?: number
}>(), {
    layout: 'grid',
    readonly: false,
    defaultExpanded: false,
    showShareToTeam: false,
    showRelatedDocs: true,
})

const emit = defineEmits<{
    (e: 'edit', item: ConfigItem): void
    (e: 'delete', item: ConfigItem): void
    (e: 'clone', item: ConfigItem): void
    (e: 'move', item: ConfigItem): void
    (e: 'toggle-status', item: ConfigItem): void
    (e: 'rotate', item: ConfigItem): void
    (e: 'open-detail', item: ConfigItem): void
    (e: 'connect-ssh', item: ConfigItem): void
    (e: 'share-to-team', item: ConfigItem): void
}>()

const { t, locale } = useI18n()

const fieldLabels = computed<Record<string, string>>(() => ({
    provider: t('devWorkspace.configCard.labels.provider'),
    url: t('devWorkspace.configCard.labels.url'),
    tokenSecret: t('devWorkspace.configCard.labels.tokenSecret'),
    appId: t('devWorkspace.configCard.labels.appId'),
    corpId: t('devWorkspace.configCard.labels.corpId'),
    appSecret: t('devWorkspace.configCard.labels.appSecret'),
    token: t('devWorkspace.configCard.labels.token'),
    merchantId: t('devWorkspace.configCard.labels.merchantId'),
    apiV3Key: t('devWorkspace.configCard.labels.apiV3Key'),
    merchantPrivateKey: t('devWorkspace.configCard.labels.merchantPrivateKey'),
    accessKeyId: t('devWorkspace.configCard.labels.accessKeyId'),
    secretId: t('devWorkspace.configCard.labels.secretId'),
    accessKeySecret: t('devWorkspace.configCard.labels.accessKeySecret'),
    secretKey: t('devWorkspace.configCard.labels.secretKey'),
    smtpHost: t('devWorkspace.configCard.labels.smtpHost'),
    signName: t('devWorkspace.configCard.labels.signName'),
    apiKey: t('devWorkspace.configCard.labels.apiKey'),
    authToken: t('devWorkspace.configCard.labels.authToken'),
    measurementId: t('devWorkspace.configCard.labels.measurementId'),
    siteId: t('devWorkspace.configCard.labels.siteId'),
    appKey: t('devWorkspace.configCard.labels.appKey'),
    dsn: t('devWorkspace.configCard.labels.dsn'),
    orgSlug: t('devWorkspace.configCard.labels.orgSlug'),
    webKey: t('devWorkspace.configCard.labels.webKey'),
    ak: t('devWorkspace.configCard.labels.ak'),
    key: t('devWorkspace.configCard.labels.key'),
    masterSecret: t('devWorkspace.configCard.labels.masterSecret'),
    keyId: t('devWorkspace.configCard.labels.keyId'),
    teamId: t('devWorkspace.configCard.labels.teamId'),
    captchaId: t('devWorkspace.configCard.labels.captchaId'),
    siteKey: t('devWorkspace.configCard.labels.siteKey'),
    captchaKey: t('devWorkspace.configCard.labels.captchaKey'),
    host: t('devWorkspace.configCard.labels.host'),
    port: t('devWorkspace.configCard.labels.port'),
    database: t('devWorkspace.configCard.labels.database'),
    username: t('devWorkspace.configCard.labels.username'),
    password: t('devWorkspace.configCard.labels.password'),
    auth: t('devWorkspace.configCard.labels.auth'),
    sshKey: t('devWorkspace.configCard.labels.sshKey'),
    system: t('devWorkspace.configCard.labels.system'),
    login: t('devWorkspace.configCard.labels.login'),
    account: t('devWorkspace.configCard.labels.account'),
    mfa: t('devWorkspace.configCard.labels.mfa'),
    type: t('devWorkspace.configCard.labels.type'),
    content: t('devWorkspace.configCard.labels.content'),
    model: t('devWorkspace.configCard.labels.model'),
    notes: t('devWorkspace.configCard.labels.notes'),
    panel: t('devWorkspace.configCard.labels.panel'),
    endpoint: t('devWorkspace.configCard.labels.endpoint'),
    identity: t('devWorkspace.configCard.labels.identity'),
    secret: t('devWorkspace.configCard.labels.secret'),
    name: t('devWorkspace.configCard.labels.name'),
}))
const environmentLabels = computed<Record<string, string>>(() => ({
    production: t('devWorkspace.configCard.environments.production'),
    staging: t('devWorkspace.configCard.environments.staging'),
    testing: t('devWorkspace.configCard.environments.testing'),
    development: t('devWorkspace.configCard.environments.development'),
    other: t('devWorkspace.configCard.environments.other'),
}))
const statusLabels = computed<Record<string, string>>(() => ({
    active: t('devWorkspace.configCard.statuses.active'),
    expiring: t('devWorkspace.configCard.statuses.expiring'),
    expired: t('devWorkspace.configCard.statuses.expired'),
    'rotation-due': t('devWorkspace.configCard.statuses.rotationDue'),
    disabled: t('devWorkspace.configCard.statuses.disabled'),
}))
const accessTypeLabels = computed<Record<string, string>>(() => ({
    git: t('devWorkspace.configCard.accessTypes.git'),
    package: t('devWorkspace.configCard.accessTypes.package'),
    cicd: t('devWorkspace.configCard.accessTypes.cicd'),
    registry: t('devWorkspace.configCard.accessTypes.registry'),
    sshconfig: t('devWorkspace.configCard.accessTypes.sshconfig'),
    env: t('devWorkspace.configCard.accessTypes.env'),
    debug: t('devWorkspace.configCard.accessTypes.debug'),
    custom: t('devWorkspace.configCard.accessTypes.custom'),
}))

function L(key: string) {
    return fieldLabels.value[key] || key
}

interface DisplayField {
    key: string
    label: string
    value: string
    rawValue?: string
    copyValue?: string
    openValue?: string
    monospace?: boolean
    placeholder?: boolean
}

const showPlainText = ref(false)
const showCopyMenu = ref(false)
const showActionMenu = ref(false)
const testingConnection = ref(false)
const copyMenuRef = ref<HTMLElement | null>(null)
const actionMenuRef = ref<HTMLElement | null>(null)

const copyFormats = computed(() => getExportFormats(props.item))
const primaryCopyLabel = computed(() => copyFormats.value.length > 1
    ? t('devWorkspace.configCard.actions.copyConfig')
    : copyFormats.value[0]?.label || t('devWorkspace.configCard.actions.copy'))

function toggleCopyMenu() {
    showCopyMenu.value = !showCopyMenu.value
    showActionMenu.value = false
}

async function handlePrimaryCopy() {
    if (copyFormats.value.length > 1) {
        toggleCopyMenu()
        return
    }

    const field = primaryCopyField.value
    if (field?.copyValue) {
        await copyField(field.label, field.copyValue)
    }
}

function shareToTeamFromMenu() {
    emit('share-to-team', props.item)
    showActionMenu.value = false
}

/** 问 AI / 加入引用：通过全局事件交给助手抽屉，卡片不需要知道助手实现 */
function askAiFromMenu(refOnly: boolean) {
    window.dispatchEvent(new CustomEvent('nokuo-open-ai-assistant', {
        detail: { itemIds: [props.item.id], openDrawer: !refOnly },
    }))
    if (refOnly) {
        notificationService.success(t('aiAssistant.addedRefToast', { name: props.item.name }))
    }
    showActionMenu.value = false
}

function emitAction(action: 'clone' | 'move' | 'toggle-status' | 'rotate' | 'delete') {
    if (action === 'clone') emit('clone', props.item)
    else if (action === 'move') emit('move', props.item)
    else if (action === 'toggle-status') emit('toggle-status', props.item)
    else if (action === 'rotate') emit('rotate', props.item)
    else emit('delete', props.item)
    showActionMenu.value = false
}

async function copyAsFormat(formatId: string) {
    const format = copyFormats.value.find((f) => f.id === formatId)
    if (!format || format.disabledReason) return

    try {
        await clipboardService.writeText(format.value)
        notificationService.success(t('devWorkspace.configCard.notifications.copiedAs', { format: format.label }))
    } catch (error) {
        notificationService.error(t('devWorkspace.configCard.notifications.copyFailed'))
    }

    showCopyMenu.value = false
}

// 点击外部关闭菜单
function handleClickOutside(event: MouseEvent) {
    if (copyMenuRef.value && !copyMenuRef.value.contains(event.target as Node)) {
        showCopyMenu.value = false
    }
    if (actionMenuRef.value && !actionMenuRef.value.contains(event.target as Node)) {
        showActionMenu.value = false
    }
}

watch([showCopyMenu, showActionMenu], ([copyVisible, actionVisible]) => {
    if (copyVisible || actionVisible) {
        document.addEventListener('click', handleClickOutside)
    } else {
        document.removeEventListener('click', handleClickOutside)
    }
})

onUnmounted(() => {
    document.removeEventListener('click', handleClickOutside)
})

const iconComponent = computed(() => {
    const categoryIcons: Record<ConfigCategoryId, Component> = {
        'project-entry': Globe,
        credentials: KeyRound,
        infrastructure: Server,
        'external-services': Puzzle,
        delivery: GitBranch,
    }
    const template = getConfigTemplate(props.item.templateId)
    if (template) return categoryIcons[template.categoryId]
    const icons: Record<string, Component> = {
        database: Database,
        server: Server,
        apikey: KeyRound,
        aiprovider: Bot,
        website: Globe,
        panel: LayoutPanelTop,
        account: UserRound,
        platform: Puzzle,
        devaccess: GitBranch,
    }
    return icons[props.item.type] || Puzzle
})

const itemHasNotes = computed(() => hasNotes(props.item))

const typeLabel = computed(() => {
    const template = getConfigTemplate(props.item.templateId)
    const provider = template?.formType === 'platform'
        ? getProviderOption(String(readItemValue(props.item, 'platformType') || template.defaultValues?.platformType || ''), String(readItemValue(props.item, 'provider') || ''))
        : undefined
    return (provider?.summaryKeys ? provider.label : template?.name) || getConfigTypeLabel(props.item.type)
})

const environmentLabel = computed(() => environmentLabels.value[props.item.environment] || props.item.environment)
const statusLabel = computed(() => statusLabels.value[props.item.status] || props.item.status)
const showStatusBadge = computed(() => props.item.status !== 'active')
const expiryLabel = computed(() => {
    if (!props.item.expiresAt) return ''
    const date = new Intl.DateTimeFormat(String(locale.value), { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(props.item.expiresAt))
    return t('devWorkspace.configCard.details.expires', { date })
})
const rotationLabel = computed(() => {
    if (!props.item.nextRotationAt) return ''
    const date = new Intl.DateTimeFormat(String(locale.value), { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(props.item.nextRotationAt))
    return t('devWorkspace.configCard.details.rotate', { date })
})
const supportsRotation = computed(() => hasSensitiveFields.value || Boolean(props.item.rotationIntervalDays))
const canTestConnection = computed(() => Boolean(getConfigTemplate(props.item.templateId)?.capabilities?.some((capability) => capability === 'test-url' || capability === 'test-s3')))
const canConnectSsh = computed(() => {
    const serverType = String(readItemValue(props.item, 'serverType') || 'ssh')
    return props.item.type === 'server'
        && props.item.status !== 'disabled'
        && (serverType === 'ssh' || serverType === 'other')
})

const updatedAtText = computed(() => {
    const formatter = new Intl.DateTimeFormat(String(locale.value), {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    })
    return formatter.format(new Date(getConfigLastActivityAt(props.item, props.lastUsedAt)))
})

const activityLabel = computed(() => (
    props.lastUsedAt || props.item.lastAccessedAt
        ? t('devWorkspace.configCard.details.lastUsed')
        : t('devWorkspace.configCard.details.updated')
))

const hasSensitiveFields = computed(() => templateDisplayFields.value.some((field) => typeof field.rawValue === 'string' && field.rawValue !== field.value))

const DEFAULT_SUMMARY_FIELD_COUNT = 3

function readFieldValue(field: TemplateFieldDefinition) {
    return props.item.fields[field.key]
}

/** Read a field value from the item's fields dictionary as a string. Objects are JSON-serialized. */
function val(key: string): string {
    const v = props.item.fields[key]
    if (v === undefined || v === null || v === '') return ''
    if (typeof v === 'object') return JSON.stringify(v)
    return String(v)
}

/** Build a DisplayField from an item field key, with optional masking for sensitive values. */
function itemField(key: string, label: string, options: { secret?: boolean; mono?: boolean; open?: boolean } = {}): DisplayField {
    const raw = val(key)
    const display = raw || '-'
    return {
        key,
        label,
        value: options.secret && raw ? maskValue(raw) : display,
        rawValue: options.secret && raw ? raw : undefined,
        copyValue: raw || undefined,
        openValue: options.open && raw ? raw : undefined,
        monospace: options.mono ?? options.secret ?? options.open ?? false,
    }
}

function toDisplayField(field: TemplateFieldDefinition, value: unknown, keyPrefix = ''): DisplayField | null {
    if (value === undefined || value === null || value === '') return null
    const serialized = typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)
    const optionLabel = field.options?.find((option) => String(option.value) === serialized)?.label
    const displayValue = optionLabel || serialized
    return {
        key: `${keyPrefix}${field.key}`,
        label: field.label,
        value: field.secret ? maskValue(serialized) : displayValue,
        rawValue: field.secret ? serialized : undefined,
        copyValue: serialized,
        openValue: field.type === 'url' && !field.secret ? serialized : undefined,
        monospace: field.type === 'password' || field.type === 'url' || field.type === 'textarea',
    }
}

const templateDisplayFields = computed<DisplayField[]>(() => {
    const template = getConfigTemplate(props.item.templateId)
    if (!template) return allFields.value

    const platformType = String(readItemValue(props.item, 'platformType') || template.defaultValues?.platformType || '')
    const providerValue = String(readItemValue(props.item, 'provider') || '')
    const provider = template.formType === 'platform' ? getProviderOption(platformType, providerValue) : undefined

    const fields = template.fields
        .filter((field) => field.key !== 'name' && isTemplateFieldVisible(field, props.item.fields))
        .map((field) => {
            const displayField = toDisplayField({ ...field, secret: isSensitiveTemplateField(field) }, readFieldValue(field))
            if (displayField && field.key === 'provider' && provider) displayField.value = provider.label
            return displayField
        })
        .filter((field): field is DisplayField => !!field)

    if (template.formType === 'platform') {
        const metadata = (readItemValue(props.item, 'metadata') || {}) as Record<string, unknown>
        for (const field of provider?.fields || []) {
            if (!isTemplateFieldVisible(field, metadata)) continue
            const displayField = toDisplayField({
                key: field.key,
                label: field.label,
                type: field.type || 'text',
                options: field.options,
                secret: isSensitiveTemplateField(field),
            }, metadata[field.key] ?? field.defaultValue, 'metadata.')
            if (displayField) fields.push(displayField)
        }
    }

    return fields
})

function buildPlatformFields(item: ConfigItem): DisplayField[] {
    const platformType = String(readItemValue(item, 'platformType') || '')
    const providerValue = String(readItemValue(item, 'provider') || '')
    const providerLabel = getProviderOption(platformType, providerValue)?.label || providerValue || '-'
    const metadata = (readItemValue(item, 'metadata') || {}) as Record<string, any>
    const fields: DisplayField[] = [
        { key: 'provider', label: L('provider'), value: providerLabel, copyValue: providerValue },
    ]

    const consoleUrl = String(readItemValue(item, 'consoleUrl') || '')
    if (consoleUrl) {
        fields.push({ key: 'consoleUrl', label: L('url'), value: consoleUrl, copyValue: consoleUrl, openValue: consoleUrl, monospace: true })
    }

    const credential = String(readItemValue(item, 'credential') || '')
    if (credential) {
        fields.push({
            key: 'credential',
            label: L('tokenSecret'),
            value: maskValue(credential),
            rawValue: credential,
            copyValue: credential,
            monospace: true,
        })
    }

    const pushMetadataField = (key: string, label: string, secret = false) => {
        const value = metadata[key]
        if (!value) return
        fields.push({
            key: `metadata.${key}`,
            label,
            value: secret ? maskValue(value) : value,
            rawValue: secret ? value : undefined,
            copyValue: value,
            monospace: true,
        })
    }

    if (platformType === 'social') {
        pushMetadataField('appId', L('appId'))
        pushMetadataField('corpId', L('corpId'))
        pushMetadataField('appSecret', L('appSecret'), true)
        pushMetadataField('token', L('token'), true)
    } else if (platformType === 'payment') {
        pushMetadataField('mchId', L('merchantId'))
        pushMetadataField('appId', L('appId'))
        pushMetadataField('apiv3Key', L('apiV3Key'), true)
        pushMetadataField('privateKey', L('merchantPrivateKey'), true)
    } else if (platformType === 'cloud') {
        pushMetadataField('accessKeyId', L('accessKeyId'))
        pushMetadataField('secretId', L('secretId'))
        pushMetadataField('accessKeySecret', L('accessKeySecret'), true)
        pushMetadataField('secretKey', L('secretKey'), true)
    } else if (platformType === 'messaging') {
        pushMetadataField('smtpHost', L('smtpHost'))
        pushMetadataField('signName', L('signName'))
        pushMetadataField('apiKey', L('apiKey'), true)
        pushMetadataField('authToken', L('authToken'), true)
    } else if (platformType === 'analytics') {
        pushMetadataField('measurementId', L('measurementId'))
        pushMetadataField('siteId', L('siteId'))
        pushMetadataField('appKey', L('appKey'), true)
    } else if (platformType === 'monitoring') {
        pushMetadataField('dsn', L('dsn'), true)
        pushMetadataField('orgSlug', L('orgSlug'))
        pushMetadataField('authToken', L('authToken'), true)
    } else if (platformType === 'map') {
        pushMetadataField('webKey', L('webKey'))
        pushMetadataField('ak', L('ak'))
        pushMetadataField('key', L('key'), true)
        pushMetadataField('apiKey', L('apiKey'), true)
    } else if (platformType === 'push') {
        pushMetadataField('appKey', L('appKey'))
        pushMetadataField('masterSecret', L('masterSecret'), true)
        pushMetadataField('keyId', L('keyId'))
        pushMetadataField('teamId', L('teamId'))
    } else if (platformType === 'captcha') {
        pushMetadataField('captchaId', L('captchaId'))
        pushMetadataField('siteKey', L('siteKey'))
        pushMetadataField('captchaKey', L('captchaKey'), true)
        pushMetadataField('secretKey', L('secretKey'), true)
    }

    return fields
}

const allFields = computed<DisplayField[]>(() => {
    if (props.item.type === 'database') {
        return [
            itemField('host', L('host'), { mono: true }),
            itemField('port', L('port'), { mono: true }),
            itemField('database', L('database'), { mono: true }),
            itemField('username', L('username')),
            itemField('password', L('password'), { secret: true, mono: true }),
        ]
    }

    if (props.item.type === 'server') {
        const authType = val('authType')
        const authFields: DisplayField[] = [
            itemField('host', L('host'), { mono: true }),
            itemField('port', L('port'), { mono: true }),
            itemField('username', L('username')),
            { key: 'authType', label: L('auth'), value: authType === 'password' ? L('password') : L('sshKey'), copyValue: authType || undefined },
        ]
        authFields.push(
            authType === 'password'
                ? itemField('password', L('password'), { secret: true, mono: true })
                : itemField('privateKey', L('sshKey'), { secret: true, mono: true }),
        )
        return authFields
    }

    if (props.item.type === 'apikey') {
        return [
            itemField('provider', L('provider')),
            itemField('endpoint', L('endpoint'), { mono: true, open: true }),
            itemField('key', L('apiKey'), { secret: true, mono: true }),
            itemField('secret', L('secret'), { secret: true, mono: true }),
            itemField('note', L('notes')),
        ]
    }

    if (props.item.type === 'website') {
        return [
            itemField('url', L('url'), { mono: true, open: true }),
            itemField('websiteType', L('type')),
            itemField('note', L('notes')),
        ]
    }

    if (props.item.type === 'panel') {
        return [
            itemField('url', L('url'), { mono: true, open: true }),
            itemField('username', L('username')),
            itemField('password', L('password'), { secret: true, mono: true }),
            itemField('panelType', L('panel')),
            itemField('note', L('notes')),
        ]
    }

    if (props.item.type === 'account') {
        return [
            itemField('systemName', L('system')),
            itemField('loginUrl', L('login'), { mono: true, open: true }),
            itemField('username', L('account')),
            itemField('password', L('password'), { secret: true, mono: true }),
            itemField('mfaNote', L('mfa')),
        ]
    }

    if (props.item.type === 'platform') {
        return buildPlatformFields(props.item)
    }

    if (props.item.type === 'devaccess') {
        const accessType = val('accessType')
        return [
            { key: 'accessType', label: L('type'), value: (accessTypeLabels.value as Record<string, string>)[accessType] || accessType || '-', copyValue: accessType || undefined },
            itemField('provider', L('provider')),
            itemField('url', L('url'), { mono: true, open: true }),
            itemField('username', L('identity')),
            itemField('secret', L('tokenSecret'), { secret: true, mono: true }),
            itemField('content', L('content'), { mono: true }),
        ]
    }

    // AI provider fallback
    return [
        itemField('provider', L('provider')),
        itemField('endpoint', L('endpoint'), { mono: true, open: true }),
        itemField('defaultModel', L('model'), { mono: true }),
        itemField('apiKey', L('apiKey'), { secret: true, mono: true }),
    ]
})

const fieldPriority = [
    'host',
    'url',
    'endpoint',
    'loginUrl',
    'consoleUrl',
    'username',
    'database',
    'systemName',
    'provider',
    'accessType',
]

function getFieldPriority(field: DisplayField) {
    const index = fieldPriority.findIndex((key) => field.key === key || field.key.endsWith(`.${key}`))
    return index === -1 ? fieldPriority.length : index
}

const orderedDisplayFields = computed(() => templateDisplayFields.value
    .map((field, index) => ({ field, index }))
    .sort((a, b) => {
        const priorityDiff = getFieldPriority(a.field) - getFieldPriority(b.field)
        return priorityDiff === 0 ? a.index - b.index : priorityDiff
    })
    .map(({ field }) => field))

const summaryFields = computed(() => {
    const template = getConfigTemplate(props.item.templateId)
    const provider = template?.formType === 'platform'
        ? getProviderOption(String(readItemValue(props.item, 'platformType') || template.defaultValues?.platformType || ''), String(readItemValue(props.item, 'provider') || ''))
        : undefined
    if (provider?.summaryKeys?.length) {
        const selected = provider.summaryKeys.map((key) => templateDisplayFields.value.find((field) => field.key === key))
            .filter((field): field is DisplayField => Boolean(field))
        if (selected.length) return selected.slice(0, DEFAULT_SUMMARY_FIELD_COUNT)
    }
    return orderedDisplayFields.value.slice(0, DEFAULT_SUMMARY_FIELD_COUNT)
})

const primaryCopyField = computed(() => orderedDisplayFields.value.find((field) => !!field.copyValue))
const firstOpenField = computed(() => orderedDisplayFields.value.find((field) => !!field.openValue))

function togglePlainTextFromMenu() {
    if (showPlainText.value) {
        showPlainText.value = false
        showActionMenu.value = false
        return
    }

    void confirmDialogService.confirm({
        title: t('devWorkspace.configCard.dialogs.showPlainTextTitle'),
        message: t('devWorkspace.configCard.dialogs.showPlainTextMessage'),
        confirmLabel: t('devWorkspace.configCard.actions.showPlainText'),
        cancelLabel: t('common.cancel'),
    }).then((confirmed) => {
        if (confirmed) {
            showPlainText.value = true
        }
        showActionMenu.value = false
    })
}

function editFromMenu() {
    emit('edit', props.item)
    showActionMenu.value = false
}

async function openPrimaryLink() {
    const field = firstOpenField.value
    showActionMenu.value = false
    if (field?.openValue) await openLink(field.openValue)
}

async function testConnectionFromMenu() {
    showActionMenu.value = false
    await testConnection()
}

function connectSshFromMenu() {
    showActionMenu.value = false
    emit('connect-ssh', props.item)
}

watch(
    () => props.item.id,
    () => {
        showPlainText.value = false
    },
)

function displayFieldValue(field: DisplayField) {
    if (showPlainText.value && typeof field.rawValue === 'string') {
        return field.rawValue
    }
    return field.value
}

function maskValue(value: string) {
    if (!value) return t('devWorkspace.configCard.details.notSet')
    // 始终全掩码，不暴露任何字符，避免从卡片表面泄漏密钥片段
    return '••••••••'
}

async function copyField(label: string, value: string) {
    if (!value) {
        notificationService.warning(t('devWorkspace.configCard.notifications.emptyValue', { label }))
        return
    }

    try {
        await clipboardService.writeText(value)
        notificationService.success(t('devWorkspace.configCard.notifications.copied', { label }))
    } catch (error) {
        notificationService.error(t('devWorkspace.configCard.notifications.copyFailedWithLabel', { label }))
    }
}

async function openLink(url: string) {
    if (!url) {
        return
    }

    const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`
    const confirmed = await confirmDialogService.confirm({
        title: t('devWorkspace.configCard.dialogs.openLinkTitle'),
        message: t('devWorkspace.configCard.dialogs.openLinkMessage', { url: normalizedUrl }),
        confirmLabel: t('devWorkspace.configCard.actions.open'),
        cancelLabel: t('common.cancel'),
    })

    if (!confirmed) {
        return
    }

    await host.window.openUrl(normalizedUrl)
}

function resolveTestUrl() {
    const value = readItemValue(props.item, 'endpoint')
        || readItemValue(props.item, 'url')
        || readItemValue(props.item, 'loginUrl')
        || readItemValue(props.item, 'consoleUrl')
    if (!value || typeof value !== 'string') return ''
    return /^https?:\/\//i.test(value) ? value : `https://${value}`
}

async function testUrlConnection() {
    const url = resolveTestUrl()
    if (!url) throw new Error(t('devWorkspace.configCard.dialogs.noTestableUrl'))
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), 8000)
    try {
        await fetch(url, {
            method: 'HEAD',
            mode: 'no-cors',
            cache: 'no-store',
            signal: controller.signal,
        })
    } finally {
        window.clearTimeout(timeoutId)
    }
}

async function testS3Connection() {
    if (!host.runtime.hasNativeHost) throw new Error(t('devWorkspace.configCard.dialogs.s3Unavailable'))
    const metadata = (readItemValue(props.item, 'metadata') || {}) as Record<string, string>
    const accessKeyId = metadata.accessKeyId || metadata.secretId || ''
    const secretAccessKey = metadata.secretAccessKey || metadata.accessKeySecret || metadata.secretKey || ''
    const endpoint = String(readItemValue(props.item, 'endpoint') || '')
    const region = String(readItemValue(props.item, 'region') || '')
    const bucket = String(readItemValue(props.item, 'bucket') || '')
    if (!endpoint || !region || !bucket || !accessKeyId || !secretAccessKey) {
        throw new Error(t('devWorkspace.configCard.errors.s3MissingFields'))
    }
    const result = await host.s3.testConnection({
        endpoint,
        region,
        bucket,
        accessKeyId,
        secretAccessKey,
        enabled: true,
        syncEnabled: false,
    })
    if (!result.success) throw new Error(result.message || t('devWorkspace.configCard.dialogs.s3ConnectionFailed'))
}

async function testConnection() {
    const template = getConfigTemplate(props.item.templateId)
    if (!template || testingConnection.value) return
    testingConnection.value = true
    try {
        if (template.capabilities?.includes('test-s3')) await testS3Connection()
        else await testUrlConnection()
        notificationService.success(t('devWorkspace.configCard.notifications.connectivitySuccess'))
    } catch (error) {
        const message = error instanceof Error && error.name === 'AbortError'
            ? t('devWorkspace.configCard.notifications.connectionTimedOut')
            : error instanceof Error ? error.message : t('devWorkspace.configCard.notifications.connectivityFailed')
        notificationService.error(message)
    } finally {
        testingConnection.value = false
    }
}
</script>

<style scoped lang="scss">
/* ===== Base card ===== */
.config-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 11px 12px 10px;
  border: 1px solid var(--workspace-line);
  --app-text-primary: var(--workspace-ink);
  --app-text-muted: var(--workspace-muted);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  position: relative;
  cursor: pointer;
  transition: box-shadow var(--app-motion-fast), border-color var(--app-motion-fast);

  &:hover {
    box-shadow: var(--app-shadow-card);
    border-color: var(--workspace-accent-line);
  }

  &.is-referenced {
    border-color: var(--workspace-accent-ink);
    box-shadow: inset 0 0 0 1px var(--workspace-accent-ink);
  }

  &:focus-visible {
    outline: 2px solid var(--workspace-accent-ink);
    outline-offset: -2px;
  }

  &.is-readonly {
    transform: none;
    box-shadow: none;
    &:hover { transform: none; box-shadow: none; }
  }

  &.is-disabled {
    opacity: 0.64;
  }

  &.is-menu-open {
    z-index: 60;
  }
}

/* ===== Type badge ===== */
.card-notes-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: var(--app-radius-sm);
  background: color-mix(in srgb, var(--app-accent-soft) 70%, var(--app-surface));
  color: var(--app-accent);
  flex: 0 0 auto;
}

.card-type-badge {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--workspace-muted);
  font-size: var(--app-font-xs);
  font-weight: 600;
  white-space: nowrap;
}

/* ===== Icon shell ===== */
.card-icon-shell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: var(--app-radius-md);
  background: var(--workspace-accent-soft);
  color: var(--workspace-accent-ink);
  flex-shrink: 0;
}

/* ===== GRID layout ===== */
.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  min-width: 0;
  margin-bottom: var(--app-space-2);
}

.card-heading {
  display: flex;
  align-items: baseline;
  gap: var(--app-space-2);
  margin: 0 0 var(--app-space-2);
}

.card-heading .meta-time {
  flex: 0 1 auto;
  max-width: 42%;
  min-width: 0;
  margin-left: auto;
  text-overflow: ellipsis;
  overflow: hidden;
}

.card-identity {
  flex: 1;
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}

.card-name {
  margin: 0;
  min-width: 0;
  font-size: var(--app-font-lg);
  font-weight: 700;
  line-height: 1.3;
  color: var(--app-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ===== Field rows (grid) ===== */
.card-fields {
  display: grid;
  align-content: start;
  flex: 1;
  gap: 2px;
  border-top: 1px solid var(--workspace-line);
  padding-top: var(--app-space-1);
}

.card-field-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  padding: 1px 0 1px var(--app-space-1);
  border-radius: var(--app-radius-sm);
  transition: background-color 0.12s;
  min-width: 0;

  &:hover {
    background: var(--workspace-accent-soft);
  }
}

.field-label {
  color: var(--workspace-muted);
  font-size: var(--app-font-xs);
  font-weight: 500;
  white-space: nowrap;
  flex: 0 0 auto;
  max-width: 34%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.field-value {
  flex: 1;
  text-align: right;
  min-width: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.monospace {
    font-family: var(--app-font-mono);
    font-size: var(--app-font-xs);
  }

  &.is-link {
    border: 0;
    background: transparent;
    text-align: right;
    cursor: pointer;
    padding: 0;
    color: var(--app-text-primary);

    &:hover {
      color: var(--app-accent);
      text-decoration: underline;
      text-decoration-style: dotted;
      text-underline-offset: 2px;
    }
  }
}

.field-copy-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  flex: 0 0 auto;
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);

  &:hover {
    background: var(--workspace-accent-line);
    color: var(--workspace-accent-ink);
  }
}

/* ===== Meta bar (grid) ===== */
.card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  margin-top: var(--app-space-1);
  padding-top: var(--app-space-2);
  border-top: 1px solid var(--workspace-line);
  min-height: 35px;
  min-width: 0;
}

.card-meta-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-1);
  min-width: 0;
}

.meta-env {
  display: inline-flex;
  white-space: nowrap;
  align-items: center;
  min-height: 19px;
  padding: 0 6px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border);
  background: var(--workspace-bg);
  color: var(--workspace-muted);
  font-size: var(--app-font-xs);
  font-weight: 600;
}

.meta-status {
  display: inline-flex;
  white-space: nowrap;
  align-items: center;
  min-height: 19px;
  padding: 0 6px;
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-surface-subtle) 60%, transparent);
  color: var(--app-text-muted);
  font-size: var(--app-font-2xs);
  font-weight: 600;

  &.is-expiring { color: var(--app-warning); }
  &.is-expired,
  &.is-rotation-due,
  &.is-disabled {
    color: var(--app-danger);
    background: color-mix(in srgb, var(--app-danger-soft) 54%, var(--app-surface));
  }
}

.meta-expiry {
  overflow-wrap: anywhere;
  color: var(--app-text-muted);
  font-size: var(--app-font-2xs);
  &.warning { color: var(--app-warning); }
}

.meta-time {
  font-size: var(--app-font-2xs);
  color: var(--app-text-muted);
  white-space: nowrap;
  flex: 0 0 auto;
}

/* ===== More button ===== */
.card-more-wrapper {
  position: relative;
}

.card-more-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  transition: background-color 0.12s, color 0.12s;

  &:hover {
    background: color-mix(in srgb, var(--app-surface-subtle) 70%, transparent);
    color: var(--app-text-primary);
  }
}

.field-copy-btn:focus-visible,
.card-copy-trigger:focus-visible,
.card-more-btn:focus-visible,
.card-ai-btn:focus-visible {
  outline: 2px solid var(--workspace-accent-ink);
  outline-offset: 1px;
}

/* ===== AI 快捷按钮（列表/卡片常驻） ===== */
.card-ai-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--app-space-1);
  height: 26px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--app-radius-sm);
  background: var(--workspace-accent-soft);
  color: var(--workspace-accent-ink);
  font-size: var(--app-font-xs);
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  flex: none;
  transition: background-color 0.12s, color 0.12s;
}

.card-ai-btn:hover, .is-referenced .card-ai-btn {
  color: #fff;
  background: var(--workspace-action);
}

/* ===== Copy trigger button (grid bottom) ===== */
.card-copy-menu {
  position: relative;
  margin-left: auto;
  min-width: 0;
  max-width: 100%;
}

.card-meta .card-copy-menu {
  flex: none;
  max-width: 54%;
}

.card-copy-trigger {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  max-width: 100%;
  gap: var(--app-space-1);
  min-height: 26px;
  padding: 0 var(--app-space-2);
  border: 0;
  border-radius: var(--app-radius-sm);
  background: var(--workspace-accent-soft);
  color: var(--workspace-accent-ink);
  font-size: var(--app-font-sm);
  font-weight: 600;
  cursor: pointer;

  > span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  svg { flex: none; }

  &:hover, &[aria-expanded="true"] {
    background: var(--workspace-accent-line);
  }
}

.copy-chevron {
  transition: transform 0.15s;
  &.is-open { transform: rotate(180deg); }
}

/* ===== Dropdowns (action & copy) ===== */
.action-dropdown,
.copy-dropdown {
  position: absolute;
  z-index: 80;
  min-width: 146px;
  padding: 3px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-elevated);
  box-shadow: var(--app-shadow-popover);
  animation: card-menu-in 0.12s ease-out;
}

.action-dropdown {
  top: calc(100% + 4px);
  right: 0;
}

.copy-dropdown {
  &.copy-dropdown--up {
    bottom: calc(100% + 4px);
    right: 0;
  }
  &.copy-dropdown--right {
    top: calc(100% + 4px);
    right: 0;
  }
}

.dropdown-item {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  width: 100%;
  padding: 6px 10px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  text-align: left;
  cursor: pointer;
  transition: background-color 0.08s, color 0.08s;

  &:hover:not(.is-disabled) {
    background: color-mix(in srgb, var(--app-accent-soft) 56%, var(--app-surface));
    color: var(--app-accent);
  }

  &.is-disabled {
    color: var(--app-text-placeholder);
    cursor: not-allowed;
  }

  &.danger {
    color: var(--app-danger);
  }
}

@keyframes card-menu-in {
  from { opacity: 0; transform: translateY(-3px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ===== LIST layout ===== */
.config-card.is-list {
  padding: 10px 14px;
  width: 100%;
  align-self: stretch;
  background: var(--app-surface);

  &:hover {
    box-shadow: var(--app-shadow-card);
  }
}

.list-card-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  width: 100%;
  min-width: 0;
}

.list-card-left {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--app-space-1) var(--app-space-3);
}

.list-card-top {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}

.list-card-name {
  margin: 0;
  font-size: var(--app-font-md);
  font-weight: 600;
  color: var(--app-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.list-card-fields {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  column-gap: 0;
  row-gap: 3px;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  line-height: 1.35;
}

.list-field {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  min-width: 0;
}

.list-field-sep {
  color: var(--app-text-placeholder);
  margin: 0 7px;
  flex: 0 0 auto;
}

.list-field-label {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 500;
  white-space: nowrap;
  flex: 0 0 auto;
}

.list-field-value {
  min-width: 0;
  max-width: 200px;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.monospace {
    font-family: var(--app-font-mono);
    font-size: var(--app-font-xs);
  }

  &.is-link {
    border: 0;
    background: transparent;
    text-align: left;
    cursor: pointer;
    padding: 0;
    &:hover { color: var(--app-accent); text-decoration: underline; }
  }
}

.list-card-meta-row {
  grid-area: 1 / 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  min-width: 0;
}

.list-card-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  flex: 0 0 auto;
}

/* ===== Spinner ===== */
.is-spinning {
  animation: config-card-spin 0.9s linear infinite;
}

@keyframes config-card-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* ===== Responsive ===== */
@container workspace (max-width: 800px) {
  .list-card-left {
    grid-template-columns: minmax(0, 1fr);
  }

  .list-card-meta-row {
    grid-area: auto;
    flex-wrap: wrap;
  }

  .list-card-row {
    align-items: flex-start;
  }

  .list-card-actions {
    flex-wrap: wrap;
    justify-content: flex-end;
    max-width: 45%;
  }
}
</style>
