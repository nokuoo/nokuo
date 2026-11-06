<template>
  <slot />
</template>

<script setup lang="ts">
import { provide, ref, computed, toRef } from 'vue'
import { 
  useFloating, 
  autoUpdate, 
  offset, 
  flip, 
  shift,
  type Placement
} from '@floating-ui/vue'
import { MENU_SUB_CONTEXT_KEY } from '../utils'

const props = withDefaults(defineProps<{
  open?: boolean
  placement?: Placement
}>(), {
  open: undefined,
  placement: 'right-start'
})

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'open-change', value: boolean): void
}>()

// State handling
const internalOpen = ref(false)
const isOpen = computed({
  get: () => props.open !== undefined ? props.open : internalOpen.value,
  set: (val: boolean) => {
    internalOpen.value = val
    emit('update:open', val)
    emit('open-change', val)
  }
})

const setOpen = (val: boolean) => {
  isOpen.value = val
}

const openMenu = () => {
  cancelClose()
  setOpen(true)
}

const closeMenu = () => {
  cancelClose()
  setOpen(false)
}

const toggle = () => {
  if (isOpen.value) closeMenu()
  else openMenu()
}

// Timer logic
const closeTimer = ref<any>(null)

const scheduleClose = (delay: number) => {
  if (closeTimer.value) clearTimeout(closeTimer.value)
  closeTimer.value = setTimeout(() => {
    closeMenu()
  }, delay)
}

const cancelClose = () => {
  if (closeTimer.value) {
    clearTimeout(closeTimer.value)
    closeTimer.value = null
  }
}

// Floating UI
const triggerRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)

const { floatingStyles } = useFloating(triggerRef, contentRef, {
  placement: toRef(props, 'placement'),
  open: isOpen,
  whileElementsMounted: autoUpdate,
  middleware: [
    offset(4),
    flip({ padding: 5 }),
    shift({ padding: 5 }),
  ],
})

provide(MENU_SUB_CONTEXT_KEY, {
  open: isOpen,
  triggerRef,
  contentRef,
  floatingStyles,
  toggle,
  openMenu,
  closeMenu,
  scheduleClose,
  cancelClose
})
</script>
