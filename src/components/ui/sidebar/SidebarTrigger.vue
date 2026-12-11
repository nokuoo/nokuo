<template>
  <Button
    data-sidebar="trigger"
    data-style="ghost"
    :component="as"
    @click="handleClick"
    v-bind="$attrs"
  >
    <slot>
      <MessageSquareIcon class="tiptap-button-icon" />
    </slot>
  </Button>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { Button } from '@/components/ui/button'
import { MessageSquare as MessageSquareIcon } from 'lucide-vue-next'
import { SIDEBAR_CONTEXT_KEY } from '../utils'

interface SidebarTriggerProps {
  as?: string | object
}

withDefaults(defineProps<SidebarTriggerProps>(), {
  as: 'button'
})

const context = inject(SIDEBAR_CONTEXT_KEY)

const handleClick = (event: MouseEvent) => {
  context?.toggleSidebar()
}
</script>
