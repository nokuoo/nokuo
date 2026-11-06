<template>
  <div class="update-panel">
    <section class="summary-card">
      <div class="section-head">
        <h3>{{ t('settings.update.title') }}</h3>
      </div>

      <div class="version-row">
        <div class="summary-item">
          <span>{{ t('settings.update.currentVersion') }}</span>
          <strong>{{ currentVersionLabel }}</strong>
        </div>

        <AppButton variant="secondary" size="sm" :disabled="updateService.state.isChecking" @click="checkNow">
          <RefreshCw class="action-icon" :class="{ spin: updateService.state.isChecking }" :size="15" />
          {{ updateService.state.isChecking ? t('settings.update.checking') : t('settings.update.checkNow') }}
        </AppButton>
      </div>

      <div v-if="checkState" class="feedback-pill" :class="checkStateTone">
        {{ checkState }}
      </div>
    </section>

    <section v-if="availableUpdate" class="update-card">
      <div class="update-card-head">
        <div>
          <p class="section-kicker">{{ t('settings.update.availableKicker') }}</p>
          <h4>{{ t('settings.update.availableTitle', { version: availableUpdate.version }) }}</h4>
        </div>
        <span class="version-chip">{{ availableUpdate.version }}</span>
      </div>

      <dl class="meta-grid">
        <div>
          <dt>{{ t('settings.update.remoteVersion') }}</dt>
          <dd>{{ availableUpdate.version }}</dd>
        </div>
        <div>
          <dt>{{ t('settings.update.releaseDate') }}</dt>
          <dd>{{ availableUpdate.date || t('settings.update.unknownDate') }}</dd>
        </div>
      </dl>

      <div class="update-notes">
        <strong>{{ t('settings.update.releaseNotes') }}</strong>
        <pre>{{ availableUpdate.body || t('settings.update.noReleaseNotes') }}</pre>
      </div>

      <div v-if="updateService.state.isDownloading" class="download-progress">
        <div class="progress-track">
          <span :style="{ width: `${updateService.downloadPercent.value}%` }"></span>
        </div>
        <span class="progress-text">{{ updateService.downloadPercent.value }}%</span>
      </div>

      <div class="card-footer">
        <span class="footer-hint">{{ t('settings.update.downloadHint') }}</span>
        <AppButton variant="primary" size="sm" :disabled="updateService.state.isDownloading" @click="downloadAndRestart">
          <Download class="action-icon" :class="{ spin: updateService.state.isDownloading }" :size="15" />
          {{ updateService.state.isDownloading ? t('settings.update.downloading') : t('settings.update.downloadAndRestart') }}
        </AppButton>
      </div>
    </section>

  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, RefreshCw } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import { host } from '@/platform/host'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { updateService } from '@/services/update-service'
import { createLogger } from '@/services/logger-service'

const { t } = useI18n()
const logger = createLogger('UpdateSetting')

const currentVersion = ref('')
const checkState = computed(() => updateService.state.statusMessage)
const checkStateTone = computed(() => updateService.state.statusTone)
const availableUpdate = computed(() => updateService.state.availableUpdate)

const currentVersionLabel = computed(() => {
  if (currentVersion.value) return currentVersion.value
  return t('settings.update.loadingVersion')
})

function toMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return fallback
}

async function loadCurrentVersion() {
  if (!host.runtime.hasNativeHost) {
    currentVersion.value = t('settings.update.nativeOnly')
    return
  }

  try {
    const { getVersion } = await import('@tauri-apps/api/app')
    currentVersion.value = await getVersion()
  } catch (error) {
    currentVersion.value = ''
    updateService.state.statusMessage = toMessage(error, t('settings.update.versionLoadFailed'))
    updateService.state.statusTone = 'warning'
  }
}

async function checkNow() {
  logger.info('check updates button clicked')
  await updateService.checkForUpdate()
}

async function downloadAndRestart() {
  logger.info('download and restart button clicked')
  const confirmed = await confirmDialogService.confirm({
    title: t('settings.update.downloadAndRestart'),
    message: t('settings.update.installConfirmMessage'),
    confirmLabel: t('settings.update.downloadAndRestart'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) {
    logger.warn('download and restart cancelled by user')
    return
  }

  logger.info('download and restart confirmed by user')
  await updateService.downloadAndRestartUpdate()
}

onMounted(() => {
  void loadCurrentVersion()
})
</script>

<style scoped>
.update-panel {
  display: grid;
  gap: 12px;
}

.summary-card,
.update-card {
  padding: 14px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.section-head,
.update-card-head {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.section-head h3,
.update-card h4 {
  margin: 0;
  color: var(--app-text-primary);
  line-height: 1.35;
  font-weight: 650;
}

.section-head h3 {
  font-size: var(--app-font-base);
}

.update-card h4 {
  font-size: 15px;
}

.section-kicker {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.section-kicker {
  margin-bottom: 4px;
  font-size: var(--app-font-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.version-chip {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  padding: 0 10px;
  border-radius: var(--app-radius-pill);
  font-size: var(--app-font-xs);
  font-weight: 700;
  border: 1px solid var(--app-border-soft);
  background: color-mix(in srgb, var(--app-surface) 76%, var(--app-surface-muted));
  color: var(--app-text-secondary);
  flex-shrink: 0;
}

.version-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 14px;
}

.summary-item {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.summary-item span {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 600;
}

.summary-item strong {
  color: var(--app-text-primary);
  font-size: 15px;
  font-weight: 700;
  word-break: break-word;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.action-icon {
  flex-shrink: 0;
}

.feedback-pill {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  padding: 0 10px;
  border-radius: var(--app-radius-pill);
  font-size: var(--app-font-sm);
  font-weight: 600;
  margin-top: 10px;
}

.feedback-pill.success {
  background: color-mix(in srgb, var(--app-success-soft) 58%, var(--app-surface));
  color: var(--app-success);
}

.feedback-pill.warning {
  background: color-mix(in srgb, var(--app-warning-soft) 58%, var(--app-surface));
  color: var(--app-warning);
}

.feedback-pill.error {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 14px 0 0;
}

.meta-grid div {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
}

.meta-grid dt {
  margin: 0 0 4px;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 600;
}

.meta-grid dd {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  word-break: break-word;
}

.update-notes {
  padding: 10px 12px;
  margin-top: 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 78%, var(--app-surface-muted));
  max-height: 180px;
  overflow-y: auto;
}

.update-notes strong {
  display: block;
  margin-bottom: 6px;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
}

.update-notes pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--app-text-secondary);
  font-family: var(--app-font-sans, inherit);
  font-size: var(--app-font-sm);
  line-height: 1.6;
}

.download-progress {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  margin-top: 10px;
}

.progress-track {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: var(--app-border-soft);
  overflow: hidden;
}

.progress-track span {
  display: block;
  height: 100%;
  background: var(--app-accent);
  transition: width var(--app-motion-base);
}

.progress-text {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  min-width: 36px;
  text-align: right;
}

.footer-hint {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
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

@media (max-width: 900px) {
  .section-head,
  .update-card-head,
  .version-row,
  .card-footer {
    align-items: stretch;
    flex-direction: column;
  }

  .meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
