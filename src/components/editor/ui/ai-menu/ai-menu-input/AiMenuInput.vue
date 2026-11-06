<template>
  <div class="ai-menu-input">
    <textarea
      ref="inputRef"
      v-model="localValue"
      :placeholder="placeholder"
      class="ai-menu-input-field"
      rows="3"
      @keydown="handleKeyDown"
      @blur="handleBlur"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { isHotkey } from 'is-hotkey'

import './ai-menu-input.scss'

const props = withDefaults(defineProps<{
  modelValue?: string
  placeholder?: string
  autoFocus?: boolean
}>(), {
  modelValue: '',
  placeholder: '',
  autoFocus: true
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'submit': []
  'close': []
  'empty-blur': []
  'blur': []
}>()

const inputRef = ref<HTMLTextAreaElement | null>(null)
const localValue = computed({
  get: () => props.modelValue,
  set: (val: string) => emit('update:modelValue', val)
})

const handleKeyDown = (event: KeyboardEvent) => {
  if (isHotkey('backspace', event) && !localValue.value?.length) {
    event.preventDefault()
    emit('close')
  } else if (isHotkey('enter', event) && !event.shiftKey) {
    event.preventDefault()
    emit('submit')
  } else if (isHotkey('escape', event)) {
    event.preventDefault()
    emit('close')
  }
}

const handleBlur = (e: FocusEvent) => {
  const hasFocus = (e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)
  if (hasFocus) return

  if (!localValue.value) {
    emit('empty-blur')
  } else {
    emit('blur')
  }
}

onMounted(() => {
  if (props.autoFocus && inputRef.value) {
    inputRef.value.focus()
  }
})
</script>
