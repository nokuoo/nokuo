<template>
  <DropdownMenu>
    <DropdownMenuTrigger
      as="button"
      class="account-menu-trigger"
      :class="{ 'is-collapsed': collapsed }"
      type="button"
      aria-haspopup="menu"
      :aria-label="triggerLabel"
      :title="triggerLabel"
    >
      <span class="account-menu-avatar" aria-hidden="true">
        <img v-if="isAuthenticated && accountStore.avatarObjectUrl && !avatarImgError" :src="accountStore.avatarObjectUrl" alt="" class="account-menu-avatar-img" @error="avatarImgError = true" />
        <template v-else-if="isAuthenticated">{{ avatarInitial }}</template>
        <UserRound v-else :size="14" />
      </span>
      <span v-if="!collapsed" class="account-menu-trigger-text">
        <span class="account-menu-trigger-label">{{ triggerLabel }}</span>
        <span v-if="triggerSubLabel" class="account-menu-trigger-sublabel">{{ triggerSubLabel }}</span>
      </span>
      <ChevronRight v-if="!collapsed" :size="14" class="account-menu-chevron" />
    </DropdownMenuTrigger>

    <DropdownMenuContent :content-class="['account-menu-dropdown', { collapsed }]">
      <div class="account-menu-popover">
        <div v-if="isAuthenticated" class="account-menu-head">
          <div class="account-menu-head-title">
            {{ userEmailLabel }}
          </div>
        </div>

        <div v-if="isAuthenticated" class="menu-divider menu-divider-strong"></div>

        <template v-if="isAuthenticated">
          <DropdownMenuItem>
            <button class="menu-item-button" type="button" @click="handleOpenProfile">
              <UserRound :size="15" />
              <span>{{ $t('account.menuPersonalProfile') }}</span>
            </button>
          </DropdownMenuItem>
          <DropdownMenuItem>
            <button class="menu-item-button" type="button" @click="handleOpenSettings">
              <Settings :size="15" />
              <span>{{ $t('sidebar.settings') }}</span>
              <small class="menu-item-shortcut">Ctrl+,</small>
            </button>
          </DropdownMenuItem>
          <DropdownMenuItem>
            <button class="menu-item-button has-aside" type="button" @click="handleOpenUsage">
              <BarChart3 :size="15" />
              <span>{{ $t('account.menuRemainingUsage') }}</span>
              <ChevronRight :size="15" class="menu-item-chevron" />
            </button>
          </DropdownMenuItem>
          <div v-if="props.showLockAction" class="menu-divider"></div>
          <DropdownMenuItem v-if="props.showLockAction">
            <button class="menu-item-button danger" type="button" @click="handleLockVault">
              <Lock :size="15" />
              <span>{{ $t('sidebar.lockVault') }}</span>
            </button>
          </DropdownMenuItem>
          <DropdownMenuItem>
            <button class="menu-item-button danger" type="button" @click="handleLogout">
              <LogOut :size="15" />
              <span>{{ $t('account.logout') }}</span>
            </button>
          </DropdownMenuItem>
        </template>

        <template v-else>
          <DropdownMenuItem>
            <button class="menu-item-button" type="button" @click="handleOpenLogin">
              <LogIn :size="15" />
              <span>{{ $t('account.login') }}</span>
            </button>
          </DropdownMenuItem>
          <div class="menu-divider"></div>
          <DropdownMenuItem>
            <button class="menu-item-button" type="button" @click="handleOpenSettings">
              <Settings :size="15" />
              <span>{{ $t('sidebar.settings') }}</span>
            </button>
          </DropdownMenuItem>
          <DropdownMenuItem v-if="props.showLockAction">
            <button class="menu-item-button danger" type="button" @click="handleLockVault">
              <Lock :size="15" />
              <span>{{ $t('sidebar.lockVault') }}</span>
            </button>
          </DropdownMenuItem>
        </template>
      </div>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { BarChart3, ChevronRight, Lock, LogIn, LogOut, Settings, UserRound } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { notificationService } from '@/services/notification-service'
import { useAccountStore } from '@/stores/account'
import { useAccountUiStore } from '@/stores/account-ui'

const props = withDefaults(defineProps<{
  collapsed: boolean
  showLockAction?: boolean
}>(), {
  showLockAction: true,
})

const emit = defineEmits<{
  (e: 'open-settings'): void
  (e: 'lock-vault'): void
}>()

const { t } = useI18n()
const accountStore = useAccountStore()
const accountUiStore = useAccountUiStore()

const isAuthenticated = computed(() => accountStore.isAuthenticated)
const userEmailLabel = computed(() => accountStore.user?.displayName || accountStore.user?.email || t('account.menuGuestTitle'))
const avatarImgError = ref(false)
watch(() => accountStore.user?.avatarUrl, () => {
  avatarImgError.value = false
})

const avatarInitial = computed(() => {
  const source = accountStore.user?.displayName || accountStore.user?.email || ''
  return source.trim().charAt(0).toUpperCase() || 'N'
})
const triggerLabel = computed(() => {
  if (!isAuthenticated.value) return t('account.login')
  return accountStore.user?.displayName || accountStore.user?.email || t('account.menuGuestTitle')
})
const triggerSubLabel = computed(() => {
  if (!isAuthenticated.value) return t('account.notSignedIn')
  const currentUser = accountStore.user
  if (currentUser?.displayName && currentUser.email) return currentUser.email
  return ''
})

function handleOpenProfile() {
  window.dispatchEvent(new CustomEvent('nokuo-open-account-settings'))
}

function handleOpenUsage() {
  handleOpenProfile()
}

function handleOpenSettings() {
  emit('open-settings')
}

function handleOpenLogin() {
  accountUiStore.openAuthDialog('login')
}

function handleLockVault() {
  emit('lock-vault')
}

async function handleLogout() {
  if (!isAuthenticated.value) return

  const confirmed = await confirmDialogService.confirm({
    title: t('account.logout'),
    message: t('account.logoutConfirm'),
    confirmLabel: t('account.logout'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })

  if (!confirmed) return

  try {
    await accountStore.logout()
    notificationService.success(t('account.logoutSuccess'))
  } catch (error: any) {
    notificationService.error(error?.message || t('account.logoutFailed'))
  }
}
</script>

<style scoped>
.account-menu-trigger {
  width: 100%;
  min-width: 40px;
  min-height: 48px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  flex: 0 0 auto;
  gap: var(--app-space-2);
  padding: 6px 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-base);
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.account-menu-trigger.is-collapsed {
  justify-content: center;
  padding: 0;
}

.account-menu-trigger:hover {
  background: color-mix(in srgb, var(--app-accent-soft) 42%, transparent);
  color: var(--app-text-primary);
}

.account-menu-trigger:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 2px;
}

.account-menu-trigger-text {
  display: grid;
  gap: 1px;
  min-width: 0;
  text-align: left;
}

.account-menu-trigger-label {
  font-size: var(--app-font-base);
  font-weight: 600;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-menu-trigger-sublabel {
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-menu-chevron {
  margin-left: auto;
  flex: 0 0 auto;
  color: var(--app-text-muted);
}

.account-menu-avatar {
  width: 28px;
  height: 28px;
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 50%;
  background: var(--app-accent-soft);
  color: var(--app-text-primary);
  font-size: var(--app-font-xs);
  font-weight: 700;
  line-height: 1;
}

.account-menu-avatar-img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.account-menu-popover {
  display: grid;
  gap: var(--app-space-05);
}

.account-menu-dropdown {
  width: 260px;
  padding: var(--app-space-2);
}

.account-menu-dropdown.collapsed {
  width: 244px;
}

.account-menu-head {
  display: grid;
  gap: var(--app-space-05);
  padding: var(--app-space-1) var(--app-space-2) var(--app-space-05);
}

.account-menu-head-title {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 600;
  line-height: 1.2;
  word-break: break-word;
}

.menu-divider {
  height: 1px;
  margin: var(--app-space-05) var(--app-space-15);
  background: var(--app-border-soft);
}

.menu-divider-strong {
  margin-top: 0;
}

.menu-item-button {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  font: inherit;
  font-size: var(--app-font-base);
  cursor: pointer;
  text-align: left;
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.menu-item-button:hover {
  background: color-mix(in srgb, var(--app-accent-soft) 42%, transparent);
  color: var(--app-text-primary);
}

.menu-item-button.has-aside {
  justify-content: space-between;
}

.menu-item-button.danger {
  color: var(--app-danger);
}

.menu-item-button.danger:hover {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.menu-item-button small {
  margin-left: auto;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.menu-item-shortcut {
  margin-left: auto;
}

.menu-item-chevron {
  margin-left: auto;
  color: var(--app-text-muted);
}

.menu-item-button.upgrade-plus {
  color: var(--app-text-secondary);
  font-weight: 500;
}

.menu-item-button.upgrade-plus:hover {
  background: color-mix(in srgb, var(--app-accent-soft) 42%, transparent);
  color: var(--app-text-primary);
}
</style>
