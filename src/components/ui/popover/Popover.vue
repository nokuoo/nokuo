<template>
  <slot />
</template>

<script setup lang="ts">
import { ref, provide, watch, onBeforeUnmount, computed, type Ref } from 'vue'
import { 
  useFloating, 
  autoUpdate, 
  offset, 
  flip, 
  shift,
  type Placement
} from '@floating-ui/vue'
import { useOnClickOutside } from '@/hooks/use-on-click-outside'
import { POPOVER_CONTEXT_KEY } from '../utils'
import './popover.scss'

interface PopoverProps {
  initialOpen?: boolean
  placement?: Placement
  open?: boolean
}

const props = withDefaults(defineProps<PopoverProps>(), {
  initialOpen: false,
  placement: 'bottom',
})

const emit = defineEmits(['update:open'])

const uncontrolledOpen = ref(props.initialOpen)
const open = computed({
  get: () => props.open !== undefined ? props.open : uncontrolledOpen.value,
  set: (val: boolean) => {
    uncontrolledOpen.value = val
    emit('update:open', val)
  }
})

const setOpen = (val: boolean) => {
  open.value = val
}

const toggle = () => setOpen(!open.value)

const reference = ref<HTMLElement | null>(null)
const floating = ref<HTMLElement | null>(null)

const { floatingStyles } = useFloating(reference, floating, {
  placement: props.placement,
  open: open,
  whileElementsMounted: autoUpdate,
  middleware: [
    offset(4),
    flip({ padding: 4 }),
    shift({ padding: 4 }),
  ],
})

provide(POPOVER_CONTEXT_KEY, {
  open,
  setOpen,
  toggle,
  reference,
  floating,
  floatingStyles,
})

useOnClickOutside([reference, floating], (event) => {
  if (!open.value) return
  setOpen(false)
})
</script>
