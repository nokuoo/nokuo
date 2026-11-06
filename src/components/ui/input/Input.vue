<template>
  <div v-if="isTextarea" class="app-input-shell is-textarea">
    <textarea
      class="app-input app-input--textarea"
      v-bind="$attrs"
      :value="stringValue"
      :rows="rows"
      @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />
  </div>

  <div v-else class="app-input-shell" :class="{ 'has-password-toggle': isPasswordField && showPassword }">
    <input
      :type="resolvedType"
      class="app-input"
      v-bind="$attrs"
      :value="stringValue"
      @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />

    <button
      v-if="isPasswordField && showPassword"
      type="button"
      class="app-input-toggle"
      :aria-label="revealed ? '隐藏密码' : '显示密码'"
      @click="revealed = !revealed"
    >
      <Eye v-if="!revealed" :size="16" />
      <EyeOff v-else :size="16" />
    </button>

    <button
      v-if="clearable && stringValue"
      type="button"
      class="app-input-toggle"
      aria-label="清空输入"
      @click="$emit('update:modelValue', '')"
    >
      <X :size="16" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Eye, EyeOff, X } from 'lucide-vue-next'
import './input.scss'

interface InputProps {
  type?: string
  modelValue?: string | number
  showPassword?: boolean
  clearable?: boolean
  rows?: number
}

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number): void
}>()

const props = withDefaults(defineProps<InputProps>(), {
  type: 'text',
  showPassword: false,
  clearable: false,
  rows: 3,
})

const revealed = ref(false)
const isTextarea = computed(() => props.type === 'textarea')
const isPasswordField = computed(() => props.type === 'password')
const resolvedType = computed(() => (revealed.value ? 'text' : props.type))
const stringValue = computed(() => props.modelValue == null ? '' : String(props.modelValue))
const rows = computed(() => props.rows)
const showPassword = computed(() => props.showPassword)
const clearable = computed(() => props.clearable)
</script>
