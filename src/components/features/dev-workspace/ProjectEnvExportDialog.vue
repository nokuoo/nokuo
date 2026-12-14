<template>
  <AppDialog
    :model-value="dialogVisible"
    @update:model-value="dialogVisible = $event"
    :title="t('devWorkspace.exportDialog.title')"
    width="min(800px, calc(100vw - 40px))"
  >
    <div class="env-export">
      <div class="env-export__toolbar">
        <strong v-if="projectName" class="env-export__scope">{{ projectName }}</strong>
        <div class="env-export__stats">
          {{ t('devWorkspace.exportDialog.summary', { configCount, envCount }) }}
        </div>
        <div class="env-export__format-toggle" role="group" :aria-label="t('devWorkspace.exportDialog.ariaLabel')">
          <button
            type="button"
            class="format-btn"
            :class="{ active: format === 'flat' }"
            :aria-pressed="format === 'flat'"
            @click="format = 'flat'"
          >
            .env
          </button>
          <button
            type="button"
            class="format-btn"
            :class="{ active: format === 'docker-compose' }"
            :aria-pressed="format === 'docker-compose'"
            @click="format = 'docker-compose'"
          >
            Docker Compose
          </button>
        </div>
        <label v-if="format === 'flat'" class="env-export__group-toggle">
          <input v-model="groupByConfig" type="checkbox" />
          {{ t('devWorkspace.exportDialog.groupByConfig') }}
        </label>
        <p class="env-export__notice">{{ t('devWorkspace.exportDialog.notice') }}</p>
      </div>
      <pre class="env-export__preview" tabindex="0" :aria-label="t('devWorkspace.exportDialog.title')"><code>{{ aggregateOutput }}</code></pre>
    </div>

    <template #footer>
      <div class="env-export__actions">
        <AppButton v-if="hasNativeHost" variant="secondary" @click="handleSaveFile">
          <Download :size="14" />
          {{ t('devWorkspace.exportDialog.saveFile') }}
        </AppButton>
        <AppButton variant="primary" @click="handleCopy">
          <Copy :size="14" />
          {{ t('devWorkspace.exportDialog.copy') }}
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Download } from 'lucide-vue-next'
import { host } from '@/platform/host'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { clipboardService } from '@/services/clipboard-service'
import { notificationService } from '@/services/notification-service'
import type { ConfigItem } from '@/stores/devWorkspace'
import { buildProjectEnvAggregate } from './config-export-formatters'

const props = defineProps<{
  modelValue: boolean
  items: ConfigItem[]
  projectName?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const hasNativeHost = host.runtime.hasNativeHost
const { t } = useI18n()
const format = ref<'flat' | 'docker-compose'>('flat')
const groupByConfig = ref(true)

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const aggregateOutput = computed(() =>
  buildProjectEnvAggregate(props.items, {
    format: format.value,
    groupByConfig: groupByConfig.value,
  }),
)

const configCount = computed(() => props.items.length)

const envCount = computed(() => {
  const output = aggregateOutput.value
  if (!output) return 0
  if (format.value === 'docker-compose') {
    return output.split('\n').filter((line) => line.trim() && !line.startsWith('environment:')).length
  }
  return output.split('\n').filter((line) => line.includes('=') && !line.startsWith('#')).length
})

const defaultFileName = computed(() => {
  const base = props.projectName || 'project'
  return format.value === 'docker-compose'
    ? `${base}-docker-compose.yml`
    : `${base}.env`
})

async function handleCopy() {
  if (!aggregateOutput.value) {
    notificationService.warning(t('devWorkspace.exportDialog.noExportable'))
    return
  }
  await clipboardService.writeText(aggregateOutput.value)
  notificationService.success(t('devWorkspace.exportDialog.copied'))
}

async function handleSaveFile() {
  if (!aggregateOutput.value) {
    notificationService.warning(t('devWorkspace.exportDialog.noExportable'))
    return
  }
  try {
    await host.dialog.exportFile(aggregateOutput.value, defaultFileName.value)
    notificationService.success(t('devWorkspace.exportDialog.saved'))
  } catch (error) {
    const message = error instanceof Error ? error.message : t('devWorkspace.exportDialog.saveFailed')
    if (!message.includes('canceled')) {
      notificationService.error(message)
    }
  }
}
</script>

<style scoped lang="scss">
.env-export {
  display: grid;
  grid-template-columns: 216px minmax(0, 1fr);
  gap: var(--app-space-4);
}

.env-export__toolbar {
  padding: var(--app-space-3);
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-lg);
  background: var(--workspace-sidebar);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--app-space-3);
  min-width: 0;
}

.env-export__scope {
  color: var(--workspace-ink);
  font-size: var(--app-font-lg);
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.env-export__stats, .env-export__notice {
  margin: 0;
  font-size: var(--app-font-sm);
  color: var(--workspace-muted);
  line-height: 1.6;
}

.env-export__notice {
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--workspace-line);
}

.env-export__format-toggle {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--app-space-15);
}

.format-btn {
  min-height: var(--app-control-md);
  padding-inline: 10px;
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--workspace-muted);
  font-size: var(--app-font-sm);
  font-weight: 600;
  cursor: pointer;

  &.active, &:hover {
    border-color: var(--workspace-accent-line);
    background: var(--workspace-accent-soft);
    color: var(--workspace-accent-ink);
  }

  &.active {
    border-color: var(--workspace-accent-ink);
  }
}

.env-export__group-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  color: var(--workspace-ink);
  font-size: var(--app-font-sm);
  cursor: pointer;
  accent-color: var(--workspace-action);
}

.env-export__preview {
  height: clamp(206px, 46vh, 372px);
  min-width: 0;
  margin: 0;
  padding: var(--app-space-4);
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-lg);
  background: var(--workspace-code-bg);
  overflow: auto;
  user-select: text;
  color-scheme: dark;

  code {
    color: var(--workspace-code-text);
    font-family: var(--app-font-mono);
    font-size: var(--app-font-sm);
    line-height: 1.7;
    white-space: pre;
  }
}

.env-export__actions {
  display: flex;
  gap: var(--app-space-2);
  --app-accent: var(--workspace-action);
  --app-accent-strong: var(--workspace-action-hover);
  --app-text-inverse: #fff;
}

@media (max-width: 660px) {
  .env-export {
    grid-template-columns: minmax(0, 1fr);
  }

  .env-export__toolbar {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }
}
</style>
