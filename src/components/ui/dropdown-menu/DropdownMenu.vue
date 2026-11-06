<template>
  <slot />
</template>

<script setup lang="ts">
import { provide, ref, computed, toRef, onBeforeUnmount } from 'vue'
import { 
  useFloating, 
  autoUpdate, 
  offset, 
  flip, 
  shift,
  type Placement
} from '@floating-ui/vue'
import { useOnClickOutside } from '@/hooks/use-on-click-outside'
import { DROPDOWN_MENU_CONTEXT_KEY } from '../utils'
import './dropdown-menu.scss'

const props = withDefaults(defineProps<{
  open?: boolean
  placement?: Placement
}>(), {
  open: undefined,
  placement: 'bottom-start'
})

const emit = defineEmits(['update:open'])

// State handling
const internalOpen = ref(false)
const isOpen = computed({
  get: () => props.open !== undefined ? props.open : internalOpen.value,
  set: (val: boolean) => {
    internalOpen.value = val
    emit('update:open', val)
  }
})

const setOpen = (val: boolean) => {
  isOpen.value = val
}

const toggle = () => {
  const next = !isOpen.value
  setOpen(next)
}

const close = () => setOpen(false)

// Floating UI
const reference = ref<HTMLElement | null>(null)
const floating = ref<HTMLElement | null>(null)

const { floatingStyles } = useFloating(reference, floating, {
  placement: toRef(props, 'placement'),
  open: isOpen,
  whileElementsMounted: autoUpdate,
  middleware: [
    offset(4),
    flip({ padding: 5 }),
    shift({ padding: 5 }),
  ],
})

// Click outside
useOnClickOutside([reference, floating], () => {
  if (isOpen.value) {
    close()
  }
})

provide(DROPDOWN_MENU_CONTEXT_KEY, {
  open: isOpen,
  toggle,
  close,
  setOpen,
  reference,
  floating,
  floatingStyles
})
</script>
