<template>
  <div
    class="form-field"
    :class="{ 'form-field--vertical': orientation === 'vertical' }"
    :style="{ '--form-label-width': labelWidth }"
  >
    <label class="form-field__label">
      <span>{{ label }}</span>
      <span v-if="required" class="form-field__required">*</span>
    </label>

    <div class="form-field__control">
      <slot />
      <p v-if="description" class="form-field__description">{{ description }}</p>
      <p v-if="message" class="form-field__message">{{ message }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  label: string
  required?: boolean
  description?: string
  message?: string
  labelWidth?: string
  orientation?: 'horizontal' | 'vertical'
}>(), {
  required: false,
  description: '',
  message: '',
  labelWidth: '120px',
  orientation: 'horizontal',
})
</script>

<style scoped>
.form-field {
  display: grid;
  grid-template-columns: minmax(0, var(--form-label-width)) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.form-field__label {
  min-height: var(--app-control-md);
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  font-size: var(--app-font-base);
  font-weight: 600;
  color: var(--app-text-secondary);
}

.form-field__required {
  color: var(--app-danger);
}

.form-field__control {
  display: grid;
  gap: var(--app-space-15);
}

.form-field--vertical {
  grid-template-columns: 1fr;
  gap: var(--app-space-2);
}

.form-field--vertical .form-field__label {
  min-height: auto;
}

.form-field__description,
.form-field__message {
  margin: 0;
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.form-field__description {
  color: var(--app-text-muted);
}

.form-field__message {
  color: var(--app-danger);
}

@media (max-width: 720px) {
  .form-field {
    grid-template-columns: 1fr;
    gap: var(--app-space-2);
  }

  .form-field__label {
    min-height: auto;
  }
}
</style>
