<template>
  <div class="account-center">
    <section class="status-card">
      <template v-if="!isAuthenticated">
        <div class="account-empty">
          <div class="account-empty-icon">
            <AlertTriangle :size="28" />
          </div>
          <h3>{{ $t('account.notLoggedIn') }}</h3>
          <p class="account-empty-desc">{{ $t('account.loginToContinue') }}</p>
          
          <AppButton variant="primary" @click="openLoginDialog">
            <LogIn :size="15" />
            {{ $t('account.goToLogin') }}
          </AppButton>
         
        </div>
      </template>

      <template v-else>
        <div class="status-card-top">
          <div class="account-title-block">
            <div class="account-avatar-col">
              <button type="button" class="account-avatar-button" :title="$t('account.changeAvatar')" :aria-label="$t('account.changeAvatar')" :disabled="avatarBusy" @click="avatarInputRef?.click()">
                <img v-if="accountStore.avatarObjectUrl && !avatarImgError" :src="accountStore.avatarObjectUrl" alt="" class="account-avatar-img" @error="avatarImgError = true" />
                <span v-else class="account-avatar" aria-hidden="true">{{ avatarInitial }}</span>
                <span class="account-avatar-camera" aria-hidden="true"><Camera :size="12" /></span>
              </button>
              <input ref="avatarInputRef" type="file" accept="image/png,image/jpeg,image/webp" class="avatar-file-input" @change="handleAvatarChange" />
            </div>

            <AppDialog
              :model-value="cropDialogOpen"
              :title="$t('account.cropAvatarTitle')"
              :description="$t('account.cropAvatarHint')"
              width="min(420px, calc(100vw - 32px))"
              :z-index="1400"
              @update:model-value="handleCropDialogUpdate"
            >
              <div class="avatar-cropper">
                <div
                  class="avatar-crop-viewport"
                  @pointerdown="handleCropPointerDown"
                  @pointermove="handleCropPointerMove"
                  @pointerup="handleCropPointerUp"
                  @pointercancel="handleCropPointerUp"
                  @wheel.prevent="handleCropWheel"
                >
                  <img v-if="cropImageUrl" :src="cropImageUrl" alt="" class="avatar-crop-img" :style="cropImageStyle" draggable="false" />
                  <div class="avatar-crop-mask" aria-hidden="true" />
                </div>
                <div class="avatar-crop-zoom-row">
                  <ZoomOut :size="14" />
                  <input v-model.number="cropZoom" type="range" min="1" max="3" step="0.01" class="avatar-crop-range" />
                  <ZoomIn :size="14" />
                </div>
              </div>
              <template #footer>
                <AppButton v-if="user?.avatarUrl" variant="ghost" class="crop-remove-btn" :disabled="avatarBusy" @click="handleRemoveAvatar">{{ $t('account.removeAvatar') }}</AppButton>
                <AppButton variant="ghost" :disabled="avatarBusy" @click="closeCropDialog">{{ $t('common.cancel') }}</AppButton>
                <AppButton variant="primary" :disabled="avatarBusy || !cropImageUrl" @click="handleConfirmCrop">{{ $t('account.useCroppedAvatar') }}</AppButton>
              </template>
            </AppDialog>
            <div class="account-title-text">
              <h3 v-if="!editingName" class="account-name">
                {{ statusTitle }}
                <button type="button" class="icon-button" :title="$t('account.editUsername')" :aria-label="$t('account.editUsername')" @click="startEditUsername"><Pencil :size="12" /></button>
              </h3>
              <form v-else class="username-edit-form" @submit.prevent="handleSaveUsername">
                <Input v-model="usernameDraft" maxlength="32" :placeholder="$t('account.displayNamePlaceholder')" />
                <AppButton type="submit" size="sm" :disabled="usernameBusy || !usernameDraft.trim()">{{ $t('account.saveUsername') }}</AppButton>
                <AppButton type="button" variant="ghost" size="sm" :disabled="usernameBusy" @click="editingName = false">{{ $t('common.cancel') }}</AppButton>
              </form>
              <p v-if="user?.email" class="account-email">{{ user.email }}</p>
            </div>
          </div>
          <span class="status-badge" :class="statusBadgeClass">
            <BadgeCheck v-if="isPro" :size="14" />
            <AlertTriangle v-else :size="14" />
            {{ statusBadgeLabel }}
          </span>
        </div>

        <div class="status-card-body">
          <div class="status-metric">
            <span>{{ $t('account.currentPlan') }}</span>
            <strong>{{ currentPlan?.name || $t('account.freePlan') }}</strong>
          </div>
          <div class="status-metric">
            <span>{{ $t('account.subscriptionStatus') }}</span>
            <strong>{{ subscriptionStatusLabel }}</strong>
          </div>
        </div>

        <div class="status-actions">
          <template v-if="!isPro">
            <!--
            <AppButton variant="primary" size="sm" @click="openSubscriptionPage">
              <Sparkles :size="15" />
              {{ $t('account.upgradeToPlus') }}
            </AppButton>
            -->
            <p class="status-hint">{{ $t('account.upgradeHint') }}</p>
          </template>

          <template v-else>
            <AppButton variant="secondary" size="sm" :disabled="accountStore.loading || accountStore.refreshing" @click="refreshAccount">
              <RefreshCw :class="{ spin: accountStore.refreshing }" :size="15" />
              {{ $t('account.refresh') }}
            </AppButton>
            <AppButton
              v-if="accountStore.stripeConfigured"
              variant="secondary"
              size="sm"
              :disabled="checkoutBusy"
              @click="handleOpenPortal"
            >
              <ExternalLink :size="15" />
              {{ $t('account.manageBilling') }}
            </AppButton>
            <AppButton variant="ghost" size="sm" :disabled="authBusy" @click="handleLogout">
              <LogOut :size="15" />
              {{ $t('account.logout') }}
            </AppButton>
            <p class="status-hint status-hint--success">{{ $t('account.subscriptionActiveHint') }}</p>
          </template>
        </div>
      </template>
    </section>

    <section v-if="isAuthenticated" class="status-card">
      <div class="status-card-top">
        <div>
          <p class="status-eyebrow">{{ $t('account.signInMethodsEyebrow') }}</p>
          <h3>{{ $t('account.signInMethodsTitle') }}</h3>
        </div>
      </div>

      <div class="identity-list">
        <div class="identity-row">
          <span class="identity-icon" aria-hidden="true"><KeyRound :size="15" /></span>
          <div class="identity-copy">
            <strong>{{ $t('account.passwordMethod') }}</strong>
            <span>{{ hasPassword ? $t('account.passwordSet') : $t('account.passwordNotSet') }}</span>
          </div>
          <AppButton v-if="!passwordFormOpen" variant="secondary" size="sm" :disabled="identityBusy" @click="passwordFormOpen = true">{{ hasPassword ? $t('account.changePassword') : $t('account.setPassword') }}</AppButton>
          <span v-else class="status-badge" :class="hasPassword ? 'success' : 'warning'">{{ hasPassword ? $t('account.methodEnabled') : $t('account.methodDisabled') }}</span>
        </div>

        <form v-if="passwordFormOpen" class="password-form" @submit.prevent="handleSetPassword">
          <FormField v-if="hasPassword" :label="$t('account.currentPassword')" orientation="vertical">
            <Input v-model="passwordForm.currentPassword" type="password" :show-password="true" autocomplete="current-password" />
          </FormField>
          <div class="password-grid">
          <FormField :label="$t('account.newPassword')" orientation="vertical">
            <Input v-model="passwordForm.newPassword" type="password" :show-password="true" autocomplete="new-password" :placeholder="$t('account.passwordPlaceholder')" />
          </FormField>
          <FormField :label="$t('account.confirmPassword')" orientation="vertical">
            <Input v-model="passwordForm.confirmPassword" type="password" :show-password="true" autocomplete="new-password" :placeholder="$t('account.passwordPlaceholder')" />
          </FormField>
          </div>

          <p v-if="passwordInlineError" class="feedback error" role="alert">{{ passwordInlineError }}</p>

          <div class="password-form-actions">
            <AppButton type="button" variant="ghost" size="sm" :disabled="identityBusy" @click="passwordFormOpen = false; passwordInlineError = ''">{{ $t('common.cancel') }}</AppButton>
            <AppButton variant="primary" size="sm" :disabled="identityBusy || !passwordForm.newPassword">{{ $t('account.savePassword') }}</AppButton>
          </div>
        </form>

        <div v-for="identity in boundIdentities" :key="identity.provider" class="identity-row">
          <span class="identity-icon" aria-hidden="true">
            <svg v-if="identity.provider === 'google'" width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.75h3.57c2.08-1.92 3.28-4.74 3.28-8.07z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.75c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            <Github v-else :size="16" />
          </span>
          <div class="identity-copy">
            <strong>{{ providerLabel(identity.provider) }}</strong>
            <span>{{ identity.email || $t('account.identityNoEmail') }} · {{ formatLinkedDate(identity.createdAt) }}</span>
          </div>
          <AppButton variant="ghost" size="sm" :disabled="identityBusy || !canUnlink" @click="handleUnlink(identity.provider)">{{ $t('account.unlink') }}</AppButton>
        </div>

        <div v-for="provider in availableProviders" :key="provider" class="identity-row">
          <span class="identity-icon" aria-hidden="true">
            <svg v-if="provider === 'google'" width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.75h3.57c2.08-1.92 3.28-4.74 3.28-8.07z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.75c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            <Github v-else :size="16" />
          </span>
          <div class="identity-copy">
            <strong>{{ providerLabel(provider) }}</strong>
            <span>{{ $t('account.identityNotLinked') }}</span>
          </div>
          <AppButton variant="secondary" size="sm" :disabled="identityBusy" @click="handleLink(provider)">{{ $t('account.linkMethod') }}</AppButton>
        </div>
      </div>

      <p class="status-hint">{{ $t('account.identitiesHint') }}</p>
    </section>

    <p v-if="checkoutMessage" class="feedback" :class="checkoutMessageTone">
      {{ checkoutMessage }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { BadgeCheck, AlertTriangle, Camera, ExternalLink, Github, KeyRound, LogOut, Pencil, RefreshCw, ZoomIn, ZoomOut } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { notificationService } from '@/services/notification-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import AppButton from '@/components/ui/button/AppButton.vue'
import FormField from '@/components/ui/form/FormField.vue'
import { Input } from '@/components/ui/input'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { useAccountStore } from '@/stores/account'
import { useAccountUiStore } from '@/stores/account-ui'
import { accountService, type OAuthProviderName } from '@/services/account-service'
import { host } from '@/platform/host'

const { t, locale } = useI18n()
const router = useRouter()
const route = useRoute()
const accountStore = useAccountStore()
const accountUiStore = useAccountUiStore()

const authBusy = ref(false)
const checkoutBusy = ref(false)
const checkoutMessage = ref('')
const checkoutMessageTone = ref<'success' | 'warning' | 'error'>('success')

const user = computed(() => accountStore.user)
const isAuthenticated = computed(() => accountStore.isAuthenticated)
const isPro = computed(() => accountStore.isPro)
const currentPlan = computed(() => accountStore.activePlan)
const subscriptionStatusLabel = computed(() => {
  const status = accountStore.subscriptionStatus
  switch (status) {
    case 'active':
      return t('account.subscriptionActive')
    case 'trialing':
      return t('account.subscriptionTrialing')
    case 'past_due':
      return t('account.subscriptionPastDue')
    case 'canceled':
      return t('account.subscriptionCanceled')
    default:
      return t('account.subscriptionInactive')
  }
})

const statusTitle = computed(() => {
  if (!isAuthenticated.value) return t('account.notLoggedIn')
  return user.value?.displayName || user.value?.email || t('account.notSubscribed')
})

const avatarInitial = computed(() => {
  const source = user.value?.displayName || user.value?.email || ''
  return source.trim().charAt(0).toUpperCase() || 'N'
})

const statusBadgeClass = computed(() => {
  if (!isAuthenticated.value) return 'warning'
  if (isPro.value) return 'success'
  return 'warning'
})

const statusBadgeLabel = computed(() => {
  if (!isAuthenticated.value) return t('account.statusSignedOut')
  if (isPro.value) return t('account.subscriptionActive')
  return t('account.subscriptionInactive')
})

function setCheckoutMessage(message: string, tone: 'success' | 'warning' | 'error' = 'success') {
  checkoutMessage.value = message
  checkoutMessageTone.value = tone
}

function openLoginDialog() {
  accountUiStore.openAuthDialog('login')
}

function openSubscriptionPage() {
  void host.window.openUrl('https://melon.codingguy.cn/pricing')
}

async function refreshAccount() {
  if (!isAuthenticated.value) return

  try {
    await accountStore.refreshAccount()
    setCheckoutMessage(t('account.refreshed'), 'success')
  } catch (error: any) {
    notificationService.error(error?.message || t('account.refreshFailed'))
  }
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

  authBusy.value = true
  try {
    await accountStore.logout()
    setCheckoutMessage(t('account.logoutSuccess'), 'success')
    notificationService.success(t('account.logoutSuccess'))
  } catch (error: any) {
    notificationService.error(error?.message || t('account.logoutFailed'))
  } finally {
    authBusy.value = false
  }
}

async function handleOpenPortal() {
  if (!isAuthenticated.value) return

  checkoutBusy.value = true
  try {
    const result = await accountStore.openBillingPortal({
      returnUrl: new URL(router.resolve({ path: route.path, query: route.query }).href, window.location.origin).toString(),
    })

    if (result.portalUrl) {
      setCheckoutMessage(t('account.portalOpened'), 'success')
      notificationService.info(t('account.portalOpened'))
    }
  } catch (error: any) {
    const message = error?.message || t('account.portalFailed')
    setCheckoutMessage(message, 'error')
    notificationService.error(message)
  } finally {
    checkoutBusy.value = false
  }
}

const providers = ref<Record<OAuthProviderName, boolean>>({ google: false, github: false })
const identityBusy = ref(false)
const boundIdentities = computed(() => accountStore.boundIdentities)
const hasPassword = computed(() => accountStore.hasPassword)
const availableProviders = computed(() => (['google', 'github'] as OAuthProviderName[]).filter(
  (provider) => providers.value[provider] && !boundIdentities.value.some((item) => item.provider === provider),
))
const canUnlink = computed(() => hasPassword.value || boundIdentities.value.length > 1)

const providerLabel = (provider: OAuthProviderName) => (provider === 'google' ? 'Google' : 'GitHub')
const formatLinkedDate = (iso: string) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(iso))

async function loadIdentityState() {
  try {
    providers.value = (await accountService.providers()).providers
  } catch {
    providers.value = { google: false, github: false }
  }
  await accountStore.loadIdentities()
}

const passwordFormOpen = ref(false)
const passwordInlineError = ref('')
const passwordForm = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })

async function handleSetPassword() {
  if (identityBusy.value) return
  passwordInlineError.value = ''
  if (passwordForm.newPassword.length < 8) {
    passwordInlineError.value = t('account.resetPasswordTooShort')
    return
  }
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    passwordInlineError.value = t('account.passwordMismatch')
    return
  }
  identityBusy.value = true
  try {
    await accountStore.setPassword(passwordForm.newPassword, hasPassword.value ? passwordForm.currentPassword : undefined)
    passwordForm.currentPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
    passwordFormOpen.value = false
    notificationService.success(t('account.passwordChanged'))
  } catch (error: any) {
    passwordInlineError.value = error?.message || t('account.passwordSaveFailed')
  } finally {
    identityBusy.value = false
  }
}

const avatarInputRef = ref<HTMLInputElement | null>(null)
const avatarImgError = ref(false)
watch(() => user.value?.avatarUrl, () => {
  avatarImgError.value = false
})
const avatarBusy = ref(false)
const editingName = ref(false)
const usernameDraft = ref('')
const usernameBusy = ref(false)

const CROP_VIEWPORT_SIZE = 260
const cropDialogOpen = ref(false)
const cropImageUrl = ref('')
const cropImageElement = ref<HTMLImageElement | null>(null)
const cropOffset = reactive({ x: 0, y: 0 })
const cropZoom = ref(1)
const cropDragging = ref(false)
const cropLastPointer = reactive({ x: 0, y: 0 })

const cropScale = computed(() => {
  const image = cropImageElement.value
  if (!image?.naturalWidth || !image?.naturalHeight) return 1
  return Math.max(CROP_VIEWPORT_SIZE / image.naturalWidth, CROP_VIEWPORT_SIZE / image.naturalHeight) * cropZoom.value
})

const cropImageStyle = computed(() => {
  const image = cropImageElement.value
  if (!image?.naturalWidth || !image?.naturalHeight) return {}
  const scale = cropScale.value
  const offsetX = (CROP_VIEWPORT_SIZE - image.naturalWidth * scale) / 2 + cropOffset.x
  const offsetY = (CROP_VIEWPORT_SIZE - image.naturalHeight * scale) / 2 + cropOffset.y
  return {
    width: `${image.naturalWidth * scale}px`,
    height: `${image.naturalHeight * scale}px`,
    transform: `translate(${offsetX}px, ${offsetY}px)`,
  }
})

function clampCropOffset() {
  const image = cropImageElement.value
  if (!image?.naturalWidth || !image?.naturalHeight) return
  const scale = cropScale.value
  const maxX = Math.max(0, (image.naturalWidth * scale - CROP_VIEWPORT_SIZE) / 2)
  const maxY = Math.max(0, (image.naturalHeight * scale - CROP_VIEWPORT_SIZE) / 2)
  cropOffset.x = Math.min(maxX, Math.max(-maxX, cropOffset.x))
  cropOffset.y = Math.min(maxY, Math.max(-maxY, cropOffset.y))
}

watch(cropZoom, clampCropOffset)

function loadCropImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Failed to load image'))
    image.src = url
  })
}

async function handleAvatarChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || avatarBusy.value) return
  const url = URL.createObjectURL(file)
  try {
    cropImageElement.value = await loadCropImage(url)
    cropImageUrl.value = url
    cropOffset.x = 0
    cropOffset.y = 0
    cropZoom.value = 1
    cropDialogOpen.value = true
  } catch {
    URL.revokeObjectURL(url)
    notificationService.error(t('account.avatarUpdateFailed'))
  }
}

function closeCropDialog() {
  cropDialogOpen.value = false
  cropDragging.value = false
  if (cropImageUrl.value) {
    URL.revokeObjectURL(cropImageUrl.value)
    cropImageUrl.value = ''
  }
  cropImageElement.value = null
}

function handleCropDialogUpdate(open: boolean) {
  if (!open) closeCropDialog()
}

function handleCropPointerDown(event: PointerEvent) {
  cropDragging.value = true
  cropLastPointer.x = event.clientX
  cropLastPointer.y = event.clientY
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function handleCropPointerMove(event: PointerEvent) {
  if (!cropDragging.value) return
  cropOffset.x += event.clientX - cropLastPointer.x
  cropOffset.y += event.clientY - cropLastPointer.y
  cropLastPointer.x = event.clientX
  cropLastPointer.y = event.clientY
  clampCropOffset()
}

function handleCropPointerUp() {
  cropDragging.value = false
}

function handleCropWheel(event: WheelEvent) {
  const factor = event.deltaY < 0 ? 1.08 : 0.92
  cropZoom.value = Math.min(3, Math.max(1, cropZoom.value * factor))
}

async function handleConfirmCrop() {
  const image = cropImageElement.value
  if (!image || avatarBusy.value) return
  avatarBusy.value = true
  try {
    const scale = cropScale.value
    const sourceSize = CROP_VIEWPORT_SIZE / scale
    const sourceX = image.naturalWidth / 2 - sourceSize / 2 - cropOffset.x / scale
    const sourceY = image.naturalHeight / 2 - sourceSize / 2 - cropOffset.y / scale
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas unavailable')
    context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, 256, 256)
    const imageBase64 = canvas.toDataURL('image/png').split(',')[1]
    await accountStore.setAvatar(imageBase64)
    notificationService.success(t('account.avatarUpdated'))
    closeCropDialog()
  } catch (error: any) {
    notificationService.error(t('account.avatarUpdateFailed'))
  } finally {
    avatarBusy.value = false
  }
}

async function handleRemoveAvatar() {
  if (avatarBusy.value) return
  avatarBusy.value = true
  try {
    await accountStore.removeAvatar()
    closeCropDialog()
    notificationService.success(t('account.avatarUpdated'))
  } catch (error: any) {
    notificationService.error(error?.message || t('account.avatarUpdateFailed'))
  } finally {
    avatarBusy.value = false
  }
}

function startEditUsername() {
  usernameDraft.value = user.value?.displayName || ''
  editingName.value = true
  void nextTick(() => {
    document.querySelector<HTMLInputElement>('.username-edit-form input')?.focus()
  })
}

async function handleSaveUsername() {
  if (usernameBusy.value || !usernameDraft.value.trim()) return
  usernameBusy.value = true
  try {
    await accountStore.updateDisplayName(usernameDraft.value)
    editingName.value = false
    notificationService.success(t('account.usernameChanged'))
  } catch (error: any) {
    notificationService.error(error?.message || t('account.usernameSaveFailed'))
  } finally {
    usernameBusy.value = false
  }
}

async function handleLink(provider: OAuthProviderName) {
  if (identityBusy.value) return
  identityBusy.value = true
  try {
    await accountStore.linkOAuth(provider)
    notificationService.success(t('account.linkSuccess'))
  } catch (error: any) {
    notificationService.error(error?.code === 'IDENTITY_ALREADY_LINKED'
      ? t('account.oauthIdentityConflict', { provider: providerLabel(provider) })
      : error?.message || t('account.linkFailed'))
  } finally {
    identityBusy.value = false
  }
}

async function handleUnlink(provider: OAuthProviderName) {
  if (identityBusy.value) return
  const confirmed = await confirmDialogService.confirm({
    title: t('account.unlinkConfirmTitle'),
    message: t('account.unlinkConfirmMessage'),
    confirmLabel: t('account.unlink'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return

  identityBusy.value = true
  try {
    await accountStore.unlinkIdentity(provider)
    notificationService.success(t('account.unlinkSuccess'))
  } catch (error: any) {
    notificationService.error(error?.message || t('account.unlinkFailed'))
  } finally {
    identityBusy.value = false
  }
}

watch(isAuthenticated, (authed) => {
  if (authed) void loadIdentityState()
}, { immediate: true })

onMounted(() => {
  void accountStore.init()
})
</script>

<style scoped>
.account-center {
  display: grid;
  gap: 14px;
}

.account-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--app-space-5) var(--app-space-4);
  gap: var(--app-space-3);
}

.account-empty-icon {
  color: var(--app-text-muted);
  opacity: 0.6;
}

.account-empty h3 {
  margin: 0;
  font-size: var(--app-font-lg);
  font-weight: 600;
}

.account-empty-desc {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-base);
  line-height: 1.5;
}

.status-card {
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 92%, var(--app-surface-muted));
  padding: 14px;
}

.status-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.status-eyebrow {
  margin: 0 0 4px;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.status-card h3 {
  margin: 0;
  font-size: var(--app-font-md);
  line-height: 1.35;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  min-height: 26px;
  padding: 0 9px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  font-weight: 600;
  white-space: nowrap;
}

.status-badge.success {
  color: var(--app-success);
  border-color: color-mix(in srgb, var(--app-success) 18%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-success-soft) 55%, var(--app-surface));
}

.status-badge.warning {
  color: var(--app-warning);
  border-color: color-mix(in srgb, var(--app-warning) 18%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-warning-soft) 50%, var(--app-surface));
}

.status-card-body {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.status-metric {
  display: grid;
  gap: var(--app-space-1);
  padding: 10px var(--app-space-3);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
}

.status-metric span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.status-metric strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  line-height: 1.4;
}

.status-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}

.status-hint {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.status-hint--success {
  color: var(--app-success);
}

.feedback {
  margin: 0;
  padding: 10px var(--app-space-3);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-success-soft) 55%, var(--app-surface));
  color: var(--app-success);
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.feedback.warning {
  background: color-mix(in srgb, var(--app-warning-soft) 55%, var(--app-surface));
  color: var(--app-warning);
}

.feedback.error {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.password-form {
  display: grid;
  gap: var(--app-space-3);
  padding: 12px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
}

.password-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--app-space-3);
}

@media (max-width: 640px) {
  .password-grid {
    grid-template-columns: 1fr;
  }
}

.password-form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.account-avatar-col {
  display: grid;
  justify-items: center;
  gap: 4px;
  flex: 0 0 auto;
}

.account-avatar-button {
  position: relative;
  border: 0;
  padding: 0;
  border-radius: 50%;
  background: none;
  cursor: pointer;
}

.account-avatar-button:disabled {
  cursor: default;
}

.account-avatar-img {
  width: 56px;
  height: 56px;
  display: block;
  border-radius: 50%;
  object-fit: cover;
}

.account-avatar-camera {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--app-text-primary);
  color: var(--app-surface);
}

.crop-remove-btn {
  margin-right: auto;
  color: var(--app-danger);
}

.avatar-cropper {
  display: grid;
  justify-items: center;
  gap: 14px;
}

.avatar-crop-viewport {
  position: relative;
  width: 260px;
  height: 260px;
  max-width: 100%;
  overflow: hidden;
  border-radius: 12px;
  background: #111827;
  cursor: grab;
  touch-action: none;
}

.avatar-crop-viewport:active {
  cursor: grabbing;
}

.avatar-crop-img {
  position: absolute;
  left: 0;
  top: 0;
  max-width: none;
  user-select: none;
  -webkit-user-drag: none;
}

.avatar-crop-mask {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(circle at center, transparent 49.5%, rgba(0, 0, 0, 0.45) 50.5%);
}

.avatar-crop-mask::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px dashed rgba(255, 255, 255, 0.65);
}

.avatar-crop-zoom-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 260px;
  max-width: 100%;
  color: var(--app-text-muted);
}

.avatar-crop-range {
  flex: 1;
  accent-color: var(--app-text-accent, #2563eb);
}

.avatar-file-input {
  display: none;
}

.avatar-remove {
  font-size: 11px;
}

.username-edit-form {
  display: flex;
  align-items: center;
  gap: 8px;
}

.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-left: 4px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  vertical-align: middle;
}

.icon-button:hover {
  background: color-mix(in srgb, var(--app-accent-soft) 42%, transparent);
  color: var(--app-text-primary);
}

.identity-row {
  transition: background-color var(--app-motion-fast);
}

.identity-row:hover {
  background: color-mix(in srgb, var(--app-accent-soft) 35%, transparent);
}

.icon-button {
  opacity: 0.55;
  transition: opacity var(--app-motion-fast), background-color var(--app-motion-fast);
}

.account-name:hover .icon-button,
.icon-button:hover,
.icon-button:focus-visible {
  opacity: 1;
}

.account-title-text {
  display: grid;
  gap: 2px;
  min-width: 0;
  text-align: left;
}

.status-card .account-name {
  display: flex;
  align-items: center;
  gap: 2px;
  margin: 0;
  font-size: var(--app-font-lg);
  line-height: 1.3;
  color: var(--app-text-primary);
}

.account-email {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.identity-list {
  display: grid;
  gap: 8px;
  margin-top: 12px;
}

.identity-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
}

.account-title-block {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.account-avatar {
  width: 56px;
  height: 56px;
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--app-accent-soft);
  color: var(--app-text-primary);
  font-size: var(--app-font-lg);
  font-weight: 700;
  line-height: 1;
}

.identity-icon {
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--app-border-soft);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
  color: var(--app-text-secondary);
}

.identity-copy {
  display: grid;
  gap: 2px;
  flex: 1;
  min-width: 0;
}

.identity-copy strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  line-height: 1.4;
}

.identity-copy span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.spin {
  animation: rotate 0.9s linear infinite;
}

@keyframes rotate {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 960px) {
  .status-card-body {
    grid-template-columns: 1fr;
  }
}
</style>
