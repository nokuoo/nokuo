<template>
  <AppDialog
    :model-value="isActive"
    :title="title"
    :description="description"
    width="min(480px, calc(100vw - 32px))"
    :z-index="2600"
    :close-on-outside="false"
    :show-close-button="false"
    @update:model-value="handleOpenChange"
  >
    <div class="cop-progress">
      <div class="cop-progress-head">
        <span class="cop-detail" :title="detailText">{{ detailText }}</span>
        <strong v-if="isDeterminate" class="cop-percent">{{ percent }}%</strong>
      </div>
      <div
        class="cop-track"
        role="progressbar"
        aria-valuemin="0"
        :aria-valuemax="isDeterminate ? 100 : undefined"
        :aria-valuenow="isDeterminate ? percent : undefined"
        :aria-busy="!isDeterminate"
        :aria-label="detailText"
      >
        <span v-if="isDeterminate" class="cop-fill" :style="{ width: `${percent}%` }" />
        <span v-else class="cop-fill cop-fill-indeterminate" aria-hidden="true" />
      </div>
      <div class="cop-meta">
        <span v-if="countText" class="cop-count">{{ countText }}</span>
        <span v-else />
        <span v-if="elapsedText" class="cop-elapsed">{{ elapsedText }}</span>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { criticalOperationService } from '@/services/critical-operation-service'

const { t } = useI18n()

const isActive = criticalOperationService.isActive
const activeOperation = criticalOperationService.activeOperation

const progress = computed(() => activeOperation.value?.progress)

const isDeterminate = computed(() => {
  const p = progress.value
  if (!p) return false
  if (p.total && p.total > 0 && typeof p.current === 'number') return true
  return typeof p.percent === 'number' && Number.isFinite(p.percent)
})

const percent = computed(() => {
  const p = progress.value
  if (!p) return 0
  if (p.total && p.total > 0 && typeof p.current === 'number') {
    return Math.min(100, Math.max(0, Math.round((p.current / p.total) * 100)))
  }
  if (typeof p.percent === 'number' && Number.isFinite(p.percent)) {
    return Math.min(100, Math.max(0, Math.round(p.percent)))
  }
  return 0
})

const title = computed(() => (
  activeOperation.value?.reason
  || (activeOperation.value?.kind === 'update' ? t('updateProtection.title') : t('syncProtection.title'))
))

const description = computed(() => (
  activeOperation.value?.kind === 'update'
    ? t('updateProtection.description')
    : t('syncProtection.description')
))

const detailText = computed(() => progress.value?.detail || t('syncProtection.preparing'))

const countText = computed(() => {
  if (activeOperation.value?.kind === 'update') return ''
  const p = progress.value
  if (!p?.total || typeof p.current !== 'number') return ''
  return t('syncProtection.progressCount', {
    current: Math.min(p.current, p.total),
    total: p.total,
  })
})

const now = ref(Date.now())
let elapsedTimer: ReturnType<typeof setInterval> | null = null

function formatElapsed(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

const elapsedText = computed(() => {
  const startedAt = activeOperation.value?.startedAt
  if (!startedAt) return ''
  const seconds = Math.max(0, Math.floor((now.value - startedAt) / 1000))
  return t('syncProtection.elapsed', { time: formatElapsed(seconds) })
})

watch(isActive, (active) => {
  if (elapsedTimer) {
    clearInterval(elapsedTimer)
    elapsedTimer = null
  }
  if (active) {
    now.value = Date.now()
    elapsedTimer = setInterval(() => {
      now.value = Date.now()
    }, 500)
  }
})

onBeforeUnmount(() => {
  if (elapsedTimer) clearInterval(elapsedTimer)
})

function handleOpenChange() {
  // Critical operations cannot be dismissed; the dialog closes on completion.
}
</script>

<style scoped>
.cop-progress {
  display: grid;
  gap: var(--app-space-2);
}

.cop-progress-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--app-space-4);
}

.cop-detail {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--app-font-sm);
  line-height: 1.5;
  color: var(--app-text-secondary);
}

.cop-percent {
  flex: 0 0 auto;
  font-size: var(--app-font-xl);
  font-weight: 600;
  line-height: 1.2;
  color: var(--app-text-primary);
  font-variant-numeric: tabular-nums;
}

.cop-track {
  position: relative;
  height: 8px;
  overflow: hidden;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent-muted);
}

.cop-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: inherit;
  background: var(--app-accent);
  transition: width 0.25s ease-out;
}

.cop-fill::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 20%, rgba(255, 255, 255, 0.28) 50%, transparent 80%);
  transform: translateX(-100%);
  animation: cop-sheen 1.8s ease-in-out infinite;
}

.cop-fill-indeterminate {
  width: 38%;
  transition: none;
  animation: cop-indeterminate 1.4s ease-in-out infinite;
}

@keyframes cop-sheen {
  to {
    transform: translateX(100%);
  }
}

@keyframes cop-indeterminate {
  0% {
    left: 0;
  }

  50% {
    left: 62%;
  }

  100% {
    left: 0;
  }
}

.cop-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--app-space-4);
  min-height: calc(var(--app-font-sm) * 1.5);
  font-size: var(--app-font-sm);
  line-height: 1.5;
  color: var(--app-text-muted);
  font-variant-numeric: tabular-nums;
}

.cop-count,
.cop-elapsed {
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .cop-fill {
    transition: none;
  }

  .cop-fill::after,
  .cop-fill-indeterminate {
    animation: none;
  }
}
</style>
