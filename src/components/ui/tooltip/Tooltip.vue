<template>
  <slot />
</template>

<script setup lang="ts">
import { ref, provide, computed, type Ref } from 'vue'
import { 
  useFloating, 
  autoUpdate, 
  offset, 
  flip, 
  shift,
  type Placement
} from '@floating-ui/vue'
import './tooltip.scss'

interface TooltipProps {
  initialOpen?: boolean
  placement?: Placement
  open?: boolean
  delay?: number
  closeDelay?: number
}

const props = withDefaults(defineProps<TooltipProps>(), {
  initialOpen: false,
  placement: 'top',
  delay: 600,
  closeDelay: 0,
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

const reference = ref<HTMLElement | null>(null)
const floating = ref<HTMLElement | null>(null)

const { floatingStyles, update } = useFloating(reference, floating, {
  placement: props.placement,
  open: open,
  whileElementsMounted: autoUpdate,
  middleware: [
    offset(4),
    flip({
      padding: 4,
    }),
    shift({ padding: 4 }),
  ],
})

provide('tooltipContext', {
  open,
  setOpen,
  reference,
  floating,
  floatingStyles,
  delay: props.delay,
  closeDelay: props.closeDelay,
})
</script>
