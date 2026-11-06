<template>
  <div
    class="tiptap-separator"
    :data-orientation="orientation"
    role="separator"
  />
</template>

<script setup lang="ts">
import './separator.scss'

withDefaults(defineProps<{
  orientation?: 'horizontal' | 'vertical'
}>(), {
  orientation: 'horizontal'
})
</script>
