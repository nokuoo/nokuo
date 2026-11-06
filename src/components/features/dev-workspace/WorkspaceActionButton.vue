<template>
  <DropdownMenu v-if="dropdown">
    <DropdownMenuTrigger
      :as="AppButton"
      class="workspace-action-button"
      :variant="variant"
      :title="title"
      v-bind="restAttrs"
    >
      <slot />
    </DropdownMenuTrigger>
    <DropdownMenuContent>
      <slot name="content" />
    </DropdownMenuContent>
  </DropdownMenu>
  <AppButton
    v-else
    class="workspace-action-button"
    :variant="variant"
    :title="title"
    v-bind="restAttrs"
  >
    <slot />
  </AppButton>
</template>

<script setup lang="ts">
import { computed, useAttrs } from 'vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

defineOptions({ inheritAttrs: false })

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const { variant, title, dropdown } = withDefaults(defineProps<{
  variant?: ButtonVariant
  title?: string
  dropdown?: boolean
}>(), {
  variant: 'secondary',
  title: '',
  dropdown: false,
})

const attrs = useAttrs()

const restAttrs = computed(() => {
  const { class: _class, ...rest } = attrs as Record<string, unknown>
  return rest
})
</script>

<style scoped>
.workspace-action-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--app-space-2);
  min-height: var(--app-control-md);
  padding: 0 var(--app-space-3);
  font-size: var(--app-font-sm);
  font-weight: 600;
  line-height: 1.1;
}
</style>
