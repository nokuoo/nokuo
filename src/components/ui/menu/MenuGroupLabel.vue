<template>
  <div class="tiptap-menu-group-label" v-bind="$attrs">
    <slot></slot>
  </div>
</template>

<script setup lang="ts">
</script>

<style scoped>
.tiptap-menu-group-label {
  padding: 0.5rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--tt-color-text-gray);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
</style>
