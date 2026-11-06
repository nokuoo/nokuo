<template>
  <div
    v-show="visible"
    ref="rootRef"
    class="drag-handle-plugin"
    :style="handleStyle"
    data-dragging="false"
    draggable="false"
    @dragstart.prevent.stop
    @mouseenter="keepVisible"
    @mouseleave="handleRootMouseLeave"
  >
    <slot @menu-state="onMenuState" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'

const props = defineProps<{
  editor: Editor
  onNodeChange?: (data: { editor: Editor; node: ProseMirrorNode | null; pos: number }) => void
}>()

const rootRef = ref<HTMLElement | null>(null)
const visible = ref(false)
const top = ref(0)
const left = ref(0)
const currentNodePos = ref(-1)

const HANDLE_WIDTH_ESTIMATE = 44 // add-btn(20px) + drag-handle(20px) + gap(4px)
const HIDE_DELAY = 150 // ms — grace period when crossing the gap between editor and handle

// Cache the bound DOM so we can safely remove listeners even after editor destruction
let boundDom: HTMLElement | null = null
let hideTimer: ReturnType<typeof setTimeout> | null = null

const handleStyle = computed(() =>
  `position: fixed; left: ${left.value}px; top: ${top.value}px; z-index: 100; pointer-events: auto;`
)

function cancelHide() {
  if (hideTimer !== null) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
}

function scheduleHide() {
  cancelHide()
  hideTimer = setTimeout(() => {
    hideTimer = null
    hide()
  }, HIDE_DELAY)
}

function getViewDom(): HTMLElement | null {
  try {
    return props.editor?.view?.dom ?? null
  } catch {
    return null
  }
}

function findTopLevelBlock(target: EventTarget | null): HTMLElement | null {
  const viewDom = getViewDom()
  if (!viewDom || !(target instanceof HTMLElement) || !viewDom.contains(target)) return null

  let current: HTMLElement | null = target
  while (current?.parentElement && current.parentElement !== viewDom) {
    current = current.parentElement
  }

  return current?.parentElement === viewDom ? current : null
}

function updateFromBlock(block: HTMLElement) {
  const root = rootRef.value
  const viewDom = getViewDom()
  if (!root || !viewDom) return

  let pos = -1
  try {
    pos = props.editor.view.posAtDOM(block, 0)
  } catch {
    return
  }

  const node = props.editor.state.doc.nodeAt(pos)
  if (!node) return

  const blockRect = block.getBoundingClientRect()
  const handleWidth = root.offsetWidth || HANDLE_WIDTH_ESTIMATE

  currentNodePos.value = pos
  // Use viewport coordinates for position:fixed — immune to overflow:hidden clipping
  left.value = blockRect.left - handleWidth
  top.value = blockRect.top
  visible.value = props.editor.isEditable
  props.onNodeChange?.({ editor: props.editor, node, pos })
}

function handleEditorMouseMove(event: MouseEvent) {
  cancelHide()

  if (!props.editor?.isEditable) {
    hide()
    return
  }

  const block = findTopLevelBlock(event.target)
  if (!block) return

  updateFromBlock(block)
}

function handleEditorMouseLeave(event: MouseEvent) {
  const related = event.relatedTarget as Node | null
  // Moving directly into the handle — keep visible immediately
  if (related && rootRef.value?.contains(related)) return
  // Otherwise schedule a delayed hide — the user may be crossing
  // the gap between the editor and the handle
  scheduleHide()
}

function keepVisible() {
  cancelHide()
  if (currentNodePos.value >= 0) visible.value = true
}

function onMenuState(isOpen: boolean) {
  if (isOpen) cancelHide()
}

function handleRootMouseLeave(event: MouseEvent) {
  const related = event.relatedTarget as Node | null
  // Still inside the root (including the menu, which is now a child) — no-op
  if (related && rootRef.value?.contains(related)) return
  // Moving back to the editor — keep visible
  const viewDom = getViewDom()
  if (related && viewDom?.contains(related)) return
  // Otherwise schedule delayed hide
  scheduleHide()
}

function hide() {
  visible.value = false
  currentNodePos.value = -1
  props.onNodeChange?.({ editor: props.editor, node: null, pos: -1 })
}

function bind() {
  const dom = getViewDom()
  if (!dom) return
  // Unbind previous if any
  if (boundDom) {
    boundDom.removeEventListener('mousemove', handleEditorMouseMove)
    boundDom.removeEventListener('mouseleave', handleEditorMouseLeave)
  }
  dom.addEventListener('mousemove', handleEditorMouseMove)
  dom.addEventListener('mouseleave', handleEditorMouseLeave)
  boundDom = dom
}

function unbind() {
  cancelHide()
  // Use the cached DOM reference — the editor may already be destroyed
  if (boundDom) {
    boundDom.removeEventListener('mousemove', handleEditorMouseMove)
    boundDom.removeEventListener('mouseleave', handleEditorMouseLeave)
    boundDom = null
  }
}

onMounted(() => {
  bind()
  void nextTick(() => {
    const viewDom = getViewDom()
    const firstBlock = viewDom?.firstElementChild as HTMLElement | null
    if (firstBlock) updateFromBlock(firstBlock)
    hide()
  })
})

watch(() => props.editor, (editor) => {
  // Always unbind from previous, then bind to new
  unbind()
  if (editor) bind()
})

onBeforeUnmount(unbind)
</script>
