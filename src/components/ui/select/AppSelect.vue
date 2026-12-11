<template>
  <div class="app-select-root" v-bind="$attrs">
    <SelectRoot :model-value="selectedKey" @update:model-value="handleValueChange" :disabled="disabled">
      <SelectTrigger class="app-select-trigger" :class="{ 'has-value': selectedKey !== '' }" :aria-label="ariaLabel || t('common.selectOption')">
        <SelectValue :placeholder="resolvedPlaceholder" />
        <SelectIcon class="app-select-icon">
          <ChevronDown :size="16" />
        </SelectIcon>
      </SelectTrigger>

      <SelectPortal>
        <SelectContent class="app-select-content" position="popper" :side-offset="6">
          <SelectViewport class="app-select-viewport">
            <SelectItem
              v-for="option in normalizedOptions"
              :key="option.key"
              class="app-select-item"
              :value="option.key"
            >
              <SelectItemText>{{ option.label }}</SelectItemText>
              <SelectItemIndicator class="app-select-indicator">
                <Check :size="14" />
              </SelectItemIndicator>
            </SelectItem>
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  SelectContent,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from 'reka-ui'
import { Check, ChevronDown } from 'lucide-vue-next'

defineOptions({ inheritAttrs: false })

export interface AppSelectOption {
  label: string
  value: string | number
}

const props = withDefaults(defineProps<{
  modelValue?: string | number | null
  options: AppSelectOption[]
  placeholder?: string
  disabled?: boolean
  ariaLabel?: string
}>(), {
  modelValue: null,
  placeholder: '',
  disabled: false,
  ariaLabel: '',
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number): void
}>()

const { t } = useI18n()

const normalizedOptions = computed(() => props.options.map((option) => ({
  ...option,
  key: String(option.value),
})))

const resolvedPlaceholder = computed(() => {
  return props.placeholder || t('common.selectOption')
})

const selectedKey = computed(() => {
  const normalizedValue = props.modelValue == null ? '' : String(props.modelValue)
  const matched = normalizedOptions.value.find((option) => option.key === normalizedValue)
  return matched?.key || ''
})

function handleValueChange(value: string) {
  const matched = normalizedOptions.value.find((option) => option.key === value)
  if (matched) {
    emit('update:modelValue', matched.value)
  }
}
</script>

<style>
.app-select-root {
  width: 100%;
}

.app-select-trigger {
  width: 100%;
  min-height: var(--app-control-md);
  padding: 0 var(--app-space-3);
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface-elevated);
  color: var(--app-text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  font-size: var(--app-font-base);
  cursor: pointer;
  transition: border-color var(--app-motion-base), box-shadow var(--app-motion-base), background-color var(--app-motion-base);
}

.app-select-trigger:focus-visible {
  outline: none;
  border-color: var(--app-accent);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.app-select-trigger[data-placeholder] {
  color: var(--app-text-placeholder);
}

.app-select-icon {
  color: var(--app-text-muted);
}

.app-select-content {
  overflow: hidden;
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface-elevated);
  box-shadow: var(--app-shadow-popover);
  z-index: 1400;
  pointer-events: auto;
}

.app-select-viewport {
  padding: var(--app-space-15);
}

.app-select-item {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  min-height: var(--app-control-sm);
  padding: 0 var(--app-space-3);
  border-radius: var(--app-radius-md);
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  cursor: pointer;
  user-select: none;
}

.app-select-item[data-highlighted] {
  outline: none;
  background: color-mix(in srgb, var(--app-accent-soft) 72%, var(--app-surface-elevated));
}

.app-select-indicator {
  color: var(--app-accent);
}
</style>
