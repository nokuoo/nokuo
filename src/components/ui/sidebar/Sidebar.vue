<template>
  <div
    class="sidebar"
    :data-state="context?.state.value"
    :data-collapsible="context?.state.value === 'collapsed' ? collapsible : ''"
    :data-side="side"
  >
    <!-- This is what handles the sidebar gap on desktop -->
    <div
      class="sidebar-gap"
      :data-collapsible="context?.state.value === 'collapsed' ? collapsible : ''"
      :data-side="side"
    />
    <div
      class="sidebar-container"
      :data-state="context?.state.value"
      :data-collapsible="context?.state.value === 'collapsed' ? collapsible : ''"
      :data-side="side"
      v-bind="$attrs"
    >
      <div data-sidebar="sidebar" class="sidebar-main">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { inject, type Ref } from 'vue'
import { SIDEBAR_CONTEXT_KEY } from '../utils'

defineOptions({ inheritAttrs: false })

interface SidebarProps {
  side?: 'left' | 'right'
  collapsible?: 'offcanvas'
}

withDefaults(defineProps<SidebarProps>(), {
  side: 'left',
  collapsible: 'offcanvas',
})

const context = inject(SIDEBAR_CONTEXT_KEY)
</script>
