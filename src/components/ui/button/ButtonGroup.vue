<template>
  <div
    role="group"
    class="tiptap-button-group"
    :data-orientation="orientation"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import './button-group.scss'

withDefaults(defineProps<{
  orientation?: 'horizontal' | 'vertical'
}>(), {
  orientation: 'vertical',
})
</script>
