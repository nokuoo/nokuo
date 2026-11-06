<template>
  <div
    class="tiptap-menu-item"
    :class="{ 'is-active': isActive, 'is-disabled': disabled }"
    @click="handleClick"
    role="menuitem"
  >
    <slot name="render">
      <!-- Default rendering if render slot not used -->
      <slot />
    </slot>
  </div>
</template>

<script setup lang="ts">
import './menu.scss'

const props = withDefaults(defineProps<{
  disabled?: boolean
  isActive?: boolean
}>(), {
  disabled: false,
  isActive: false
})

const emit = defineEmits<{
  (e: 'click', event: MouseEvent): void
}>()

const handleClick = (e: MouseEvent) => {
  if (props.disabled) {
    e.preventDefault()
    e.stopPropagation()
    return
  }
  emit('click', e)
}
</script>
