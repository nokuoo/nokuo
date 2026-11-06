<template>
  <AppDialog
    :model-value="dialogVisible"
    @update:model-value="dialogVisible = $event"
    :title="t('devWorkspace.exportDialog.title')"
    width="680px"
  >
    <div class="env-export">
      <div class="env-export__toolbar">
        <div class="env-export__format-toggle" role="group" :aria-label="t('devWorkspace.exportDialog.ariaLabel')">
          <button
            type="button"
            class="format-btn"
            :class="{ active: format === 'flat' }"
            @click="format = 'flat'"
          >
            .env
          </button>
          <button
            type="button"
            class="format-btn"
            :class="{ active: format === 'docker-compose' }"
            @click="format = 'docker-compose'"
          >
            Docker Compose
          </button>
        </div>
        <label v-if="format === 'flat'" class="env-export__group-toggle">
          <input v-model="groupByConfig" type="checkbox" />
          {{ t('devWorkspace.exportDialog.groupByConfig') }}
        </label>
      </div>

      <div class="env-export__stats">
        {{ t('devWorkspace.exportDialog.summary', { configCount, envCount }) }}
      </div>

      <pre class="env-export__preview"><code>{{ aggregateOutput }}</code></pre>
    </div>

    <template #footer>
      <AppButton variant="secondary" @click="handleCopy">
        <Copy :size="14" />
        {{ t('devWorkspace.exportDialog.copy') }}
      </AppButton>
      <AppButton v-if="hasNativeHost" variant="secondary" @click="handleSaveFile">
        <Download :size="14" />
        {{ t('devWorkspace.exportDialog.saveFile') }}
      </AppButton>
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
  gap: 12px;
}

.env-export__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.env-export__format-toggle {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 75%, transparent);
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-surface-subtle) 58%, var(--app-surface));
}

.format-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: var(--app-radius-pill);
  background: transparent;
  color: var(--app-text-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: color var(--app-motion-base), background-color var(--app-motion-base);

  &.active {
    border-color: color-mix(in srgb, var(--app-border-soft) 86%, transparent);
    background: var(--app-surface);
    color: var(--app-text-primary);
  }

  &:not(.active):hover {
    color: var(--app-text-secondary);
    background: color-mix(in srgb, var(--app-surface-subtle) 42%, var(--app-surface));
  }
}

.env-export__group-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--app-text-secondary);
  font-size: 12px;
  cursor: pointer;

  input[type="checkbox"] {
    accent-color: var(--app-accent);
  }
}

.env-export__stats {
  color: var(--app-text-muted);
  font-size: 12px;
}

.env-export__preview {
  max-height: 360px;
  margin: 0;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  background: var(--app-surface-subtle);
  overflow: auto;

  code {
    color: var(--app-text-primary);
    font-family: var(--app-font-mono);
    font-size: 12px;
    line-height: 1.65;
    white-space: pre;
  }
}
</style>
