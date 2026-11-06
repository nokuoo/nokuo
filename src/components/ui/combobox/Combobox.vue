<template>
  <component 
    :is="as || 'input'"
    class="tiptap-combobox-input"
    v-bind="$attrs"
    role="combobox"
    aria-autocomplete="list"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
defineProps<{
  as?: string | object
}>()
</script>

<style scoped>
.tiptap-combobox-input {
  width: 100%;
  background: transparent;
  border: none;
  outline: none;
  color: inherit;
  font-family: inherit;
  font-size: inherit;
}
</style>

