<template>
  <button
    data-sidebar="rail"
    aria-label="Toggle Sidebar"
    tabindex="-1"
    title="Toggle Sidebar"
    class="sidebar-rail"
    @click="context?.toggleSidebar()"
  />
</template>

<script setup lang="ts">
import { inject } from 'vue'

const context = inject<any>('sidebarContext')
</script>
