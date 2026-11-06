<template>
  <Popover v-model:open="isOpen">
    <PopoverTrigger
      class="color-trigger" 
      :class="{ active: isOpen }"
      :title="title"
    >
      <div class="color-preview" :style="previewStyle">
        <span v-if="type === 'text'" class="default-text-icon">A</span>
      </div>
      <ChevronDown :size="12" class="chevron" />
    </PopoverTrigger>

    <PopoverContent class="color-dropdown" :portal="true" @mousedown.prevent>
      <!-- Default/Reset -->
      <div class="section default-section">
        <button class="color-item default-item" @click="selectColor(null)">
          <div class="color-swatch default-swatch"></div>
          <span>{{ $t('color.default') }}</span>
        </button>
      </div>

      <!-- Pro Color Picker -->
      <div class="picker-wrapper">
        <ColorPicker
          v-model:pureColor="localColor"
          isWidget
          format="rgb"
          shape="square"
          useType="both"
          :disableHistory="false"
          :roundHistory="true"
        />
      </div>
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { ColorPicker } from 'vue3-colorpicker'
import 'vue3-colorpicker/style.css'
import { Popover, PopoverTrigger, PopoverContent } from '../../ui/popover'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const props = defineProps<{
  modelValue?: string
  type: 'text' | 'background'
  title?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | null): void
}>()

const isOpen = ref(false)

// Computed for two-way binding with the picker
const localColor = computed({
  get: () => props.modelValue || '#000000',
  set: (val) => emit('update:modelValue', val)
})

const selectColor = (color: string | null) => {
  emit('update:modelValue', color)
  isOpen.value = false
}

// Helpers
const previewStyle = computed(() => {
  if (props.type === 'text') {
    return { color: props.modelValue || '#000000', borderBottom: `2px solid ${props.modelValue || '#000000'}` }
  } else {
    return { background: props.modelValue || 'transparent', border: props.modelValue ? '1px solid var(--app-border-soft)' : '1px solid var(--app-border)' }
  }
})
</script>

<style scoped>
.color-trigger {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px;
  border: none;
  background: transparent;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.2s;
  height: 28px;
}

.color-trigger:hover, .color-trigger.active {
  background-color: var(--app-surface-hover);
}

.color-preview {
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 2px;
  font-weight: bold;
  font-size: 14px;
}

.default-text-icon {
  line-height: 1;
}

.chevron {
  color: var(--app-text-muted);
}

.color-dropdown {
  padding: 8px;
  min-width: 240px;
}

.section {
  margin-bottom: 8px;
}

.default-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  background: transparent;
  cursor: pointer;
  border-radius: 4px;
  font-size: 14px;
  color: var(--app-text-primary);
}

.default-item:hover {
  background-color: var(--app-surface-hover);
}

.default-swatch {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  box-shadow: inset 0 0 0 2px var(--app-danger);
}

.picker-wrapper {
  /* Ensure styles for the 3rd party picker are contained */
}

/* Override some styles of vue3-colorpicker if needed */
:deep(.vc-color-wrap) {
  width: 100%;
  box-shadow: none;
}
</style>
