<template>
  <component
    :is="component"
    class="app-button"
    :class="[
      `app-button--${variant}`,
      `app-button--${size}`,
      {
        'app-button--icon-only': iconOnly,
        'app-button--block': block,
      },
    ]"
    v-bind="$attrs"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
defineOptions({ inheritAttrs: false })

withDefaults(defineProps<{
  component?: string | object
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  iconOnly?: boolean
  block?: boolean
}>(), {
  component: 'button',
  variant: 'secondary',
  size: 'md',
  iconOnly: false,
  block: false,
})
</script>

<style scoped>
.app-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--app-space-2);
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  font-size: var(--app-font-base);
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition:
    transform var(--app-motion-fast),
    background-color var(--app-motion-base),
    border-color var(--app-motion-base),
    color var(--app-motion-base),
    box-shadow var(--app-motion-base);
}

.app-button:hover:not(:disabled) {
  transform: none;
}

.app-button:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.app-button:disabled {
  opacity: 0.56;
  cursor: not-allowed;
}

.app-button--sm {
  min-height: var(--app-control-sm);
  padding: 0 10px;
}

.app-button--md {
  min-height: var(--app-control-md);
  padding: 0 var(--app-space-3);
}

.app-button--lg {
  min-height: var(--app-control-lg);
  padding: 0 14px;
}

.app-button--block {
  width: 100%;
}

.app-button--icon-only {
  width: var(--app-control-md);
  min-width: var(--app-control-md);
  padding: 0;
}

.app-button--primary {
  background: var(--app-accent);
  color: var(--app-text-inverse);
  border-color: var(--app-accent);
  box-shadow: none;
}

.app-button--primary:hover:not(:disabled) {
  background: var(--app-accent-strong);
}

.app-button--secondary {
  background: var(--app-surface);
  color: var(--app-text-primary);
  border-color: var(--app-border);
}

.app-button--secondary:hover:not(:disabled) {
  border-color: var(--app-border-strong);
  background: var(--app-surface-hover);
}

.app-button--ghost {
  background: transparent;
  color: var(--app-text-secondary);
}

.app-button--ghost:hover:not(:disabled) {
  color: var(--app-text-primary);
  background: var(--app-surface-hover);
}

.app-button--danger {
  background: var(--app-danger);
  color: var(--app-text-inverse);
  border-color: var(--app-danger);
  box-shadow: none;
}

.app-button--danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--app-danger) 84%, black);
}
</style>
