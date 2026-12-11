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
import { MENU_CONTEXT_KEY } from '../utils'
import './menu.scss'

const props = withDefaults(defineProps<{
  open?: boolean
  placement?: Placement
}>(), {
  open: undefined,
  placement: 'bottom-start'
})

const emit = defineEmits(['update:open', 'open-change'])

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

const toggle = () => {
  const next = !isOpen.value
  setOpen(next)
}

const close = () => setOpen(false)

// Floating UI
const reference = ref<HTMLElement | null>(null)
const floating = ref<HTMLElement | null>(null)
const ignoreList = new Set<HTMLElement>()

const registerIgnore = (el: HTMLElement) => {
  ignoreList.add(el)
}

const unregisterIgnore = (el: HTMLElement) => {
  ignoreList.delete(el)
}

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
useOnClickOutside([reference, floating], (event) => {
  if (!isOpen.value) return
  const target = event.target as HTMLElement
  
  for (const el of ignoreList) {
    if (el.contains(target)) return
  }
  
  close()
})

provide(MENU_CONTEXT_KEY, {
  open: isOpen,
  toggle,
  close,
  setOpen,
  reference,
  floating,
  floatingStyles,
  registerIgnore,
  unregisterIgnore
})
</script>
