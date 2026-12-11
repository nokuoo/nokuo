<template>
  <div
    :style="dynamicStyle"
    class="sidebar-wrapper"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import { ref, provide, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useEventListener } from '@/hooks/use-event-listener'
import { SIDEBAR_CONTEXT_KEY } from '../utils'
import { useIsBreakpoint } from '@/hooks/use-is-breakpoint'
import './sidebar.scss'

const SIDEBAR_COOKIE_NAME = 'sidebar_state'
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7
const SIDEBAR_WIDTH = '26rem'
const SIDEBAR_KEYBOARD_SHORTCUT = 'b'

interface SidebarProviderProps {
  defaultOpen?: boolean
  open?: boolean
  style?: any
}

const props = withDefaults(defineProps<SidebarProviderProps>(), {
  defaultOpen: true,
})

const emit = defineEmits(['update:open', 'open-change'])

const isMobile = useIsBreakpoint()
const openMobile = ref(false)

const _open = ref(props.defaultOpen)
const open = computed({
  get: () => props.open ?? _open.value,
  set: (val) => {
    if (props.open === undefined) {
      _open.value = val
    }
    emit('update:open', val)
    emit('open-change', val)
    document.cookie = `${SIDEBAR_COOKIE_NAME}=${val}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
  }
})

const toggleSidebar = () => {
  if (isMobile.value) {
    openMobile.value = !openMobile.value
  } else {
    open.value = !open.value
  }
}

const handleKeyDown = (event: KeyboardEvent) => {
  if (
    event.key === SIDEBAR_KEYBOARD_SHORTCUT &&
    (event.metaKey || event.ctrlKey)
  ) {
    event.preventDefault()
    toggleSidebar()
  }
}

useEventListener('keydown', handleKeyDown, window)

const state = computed(() => open.value ? 'expanded' : 'collapsed')

provide(SIDEBAR_CONTEXT_KEY, {
  state,
  open,
  setOpen: (val: boolean) => open.value = val,
  openMobile,
  setOpenMobile: (val: boolean) => openMobile.value = val,
  isMobile,
  toggleSidebar,
})

const dynamicStyle = computed(() => ({
  '--sidebar-width': SIDEBAR_WIDTH,
  ...props.style,
}))
</script>
