<template>
  <div
    class="clipboard-detect-banner"
    :class="{ 'clipboard-detect-banner--floating': variant === 'floating' }"
    role="status"
  >
    <div class="clipboard-detect-banner__main">
      <span class="clipboard-detect-banner__icon">
        <ClipboardPaste :size="variant === 'floating' ? 16 : 15" />
      </span>
      <div class="clipboard-detect-banner__copy">
        <div class="clipboard-detect-banner__headline">
          <strong>{{ t('devWorkspace.clipboardWatch.detectedTitle') }}</strong>
          <span v-if="candidate.typeLabel" class="clipboard-detect-banner__badge">
            {{ candidate.typeLabel }}
          </span>
          <span v-else class="clipboard-detect-banner__badge">
            {{ t('devWorkspace.clipboardWatch.genericLabel') }}
          </span>
          <span v-if="candidate.safeSummary" class="clipboard-detect-banner__summary">
            {{ candidate.safeSummary }}
          </span>
        </div>
        <span class="clipboard-detect-banner__hint">
          {{ t('devWorkspace.clipboardWatch.localOnlyHint') }}
        </span>
      </div>
      <button
        v-if="variant === 'floating'"
        type="button"
        class="clipboard-detect-banner__close"
        :aria-label="t('devWorkspace.clipboardWatch.dismissBtn')"
        @click="emit('dismiss')"
      >
        <X :size="14" />
      </button>
    </div>

    <div class="clipboard-detect-banner__actions">
      <AppButton variant="ghost" size="sm" @click="emit('dismiss')">
        {{ t('devWorkspace.clipboardWatch.dismissBtn') }}
      </AppButton>
      <AppButton variant="primary" size="sm" @click="emit('recognize')">
        <Sparkles :size="13" />
        {{ t('devWorkspace.clipboardWatch.recognizeBtn') }}
      </AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ClipboardPaste, Sparkles, X } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import type { ClipboardConfigCandidate } from '@/services/clipboard-monitor'

withDefaults(
  defineProps<{
    candidate: ClipboardConfigCandidate
    variant?: 'inline' | 'floating'
  }>(),
  {
    variant: 'inline',
  },
)

const emit = defineEmits<{
  (e: 'recognize'): void
  (e: 'dismiss'): void
}>()

const { t } = useI18n()
</script>

<style scoped>
.clipboard-detect-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
  padding: 10px 14px;
  margin-bottom: 12px;
  border: 1px solid color-mix(in srgb, var(--app-accent) 32%, var(--app-border));
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-accent-soft) 45%, var(--app-surface));
}

.clipboard-detect-banner--floating {
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
  padding: 13px 14px;
  margin-bottom: 0;
  border-color: var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-popover);
}

.clipboard-detect-banner--floating .clipboard-detect-banner__main {
  align-items: flex-start;
}

.clipboard-detect-banner--floating .clipboard-detect-banner__actions {
  justify-content: flex-end;
}

.clipboard-detect-banner__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease;
}

.clipboard-detect-banner__close:hover {
  background: var(--app-bg-muted);
  color: var(--app-text-primary);
}

.clipboard-detect-banner__main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.clipboard-detect-banner__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  flex-shrink: 0;
}

.clipboard-detect-banner__copy {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.clipboard-detect-banner__headline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: var(--app-font-sm);
  color: var(--app-text-primary);
}

.clipboard-detect-banner__badge {
  display: inline-flex;
  align-items: center;
  height: 19px;
  padding: 0 7px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border-soft);
  color: var(--app-text-secondary);
  font-size: 11px;
  font-weight: 600;
}

.clipboard-detect-banner__summary {
  font-family: var(--app-font-mono);
  font-size: var(--app-font-xs);
  color: var(--app-text-secondary);
}

.clipboard-detect-banner__hint {
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
}

.clipboard-detect-banner__actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
</style>
