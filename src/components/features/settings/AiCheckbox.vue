<template>
  <label
    class="ai-checkbox"
    :class="{
      'is-checked': modelValue,
      'is-disabled': disabled,
      'is-danger': danger,
      'is-sub': indented,
    }"
  >
    <input
      type="checkbox"
      class="ai-checkbox__native"
      :checked="modelValue"
      :disabled="disabled"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <span class="ai-checkbox__box" aria-hidden="true">
      <Check v-if="modelValue" :size="11" :stroke-width="2.8" />
    </span>
    <span class="ai-checkbox__label">
      <slot>{{ label }}</slot>
    </span>
  </label>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next'

withDefaults(defineProps<{
  modelValue: boolean
  label?: string
  disabled?: boolean
  danger?: boolean
  indented?: boolean
}>(), {
  label: '',
  disabled: false,
  danger: false,
  indented: false,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()
</script>

<style scoped>
.ai-checkbox {
  position: relative;
  display: inline-flex;
  align-items: flex-start;
  gap: 8px;
  font-size: var(--app-font-sm);
  line-height: 1.45;
  color: var(--app-text-primary);
  cursor: pointer;
  user-select: none;
}

.ai-checkbox.is-sub {
  padding-left: 22px;
  color: var(--app-text-secondary);
}

.ai-checkbox.is-danger {
  color: var(--app-danger);
  font-weight: 600;
}

.ai-checkbox.is-disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.ai-checkbox__native {
  position: absolute;
  opacity: 0;
  width: 16px;
  height: 16px;
  margin: 0;
  pointer-events: none;
}

.ai-checkbox__box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin-top: 1px;
  flex-shrink: 0;
  border-radius: var(--app-radius-xs);
  border: 1px solid var(--app-border-strong);
  background: var(--app-surface);
  color: var(--app-text-inverse);
  transition: background var(--app-motion-fast), border-color var(--app-motion-fast), box-shadow var(--app-motion-fast);
}

.ai-checkbox.is-checked .ai-checkbox__box {
  border-color: var(--app-accent);
  background: var(--app-accent);
}

.ai-checkbox.is-danger.is-checked .ai-checkbox__box {
  border-color: var(--app-danger);
  background: var(--app-danger);
}

.ai-checkbox__native:focus-visible + .ai-checkbox__box {
  box-shadow: 0 0 0 3px var(--app-focus-ring);
}
</style>
