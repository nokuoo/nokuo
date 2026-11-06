<template>
  <div class="drag-handle-container">
    <div class="add-btn" @mousedown.stop @click.stop="addBlockBelow" :title="$t('editor.dragHandle.addBlockBelow')">
        <Plus :size="16" />
      </div>
    
    <div 
      ref="handleRef"
      class="drag-handle" 
      draggable="false"
      @click="onClick" 
      @dragstart.prevent.stop
      :class="{ 'is-active': showMenu }"
    >
      <GripVertical :size="18" />
    </div>
  </div>

  <!-- Main Menu (rendered inside handle root so mouseenter/mouseleave tracking works naturally) -->
  <div
    v-if="showMenu"
    ref="menuRef"
    class="handle-menu"
    :class="{ 'is-placement-top': menuPlacement === 'top', 'submenu-opens-left': submenuOpensLeft }"
    :style="menuStyle"
    @click.stop
  >
    <div class="menu-group">
      <div class="menu-item" @click="deleteBlock">
        <Trash2 :size="14" />
        <span>{{ $t('editor.dragHandle.delete') }}</span>
        <span class="shortcut">Del</span>
      </div>
      <div class="menu-item" @click="duplicateBlock">
        <Copy :size="14" />
        <span>{{ $t('editor.dragHandle.duplicate') }}</span>
        <span class="shortcut">Cmd+D</span>
      </div>
    </div>

    <div class="divider"></div>

    <div class="menu-group">
      <div
        class="menu-item has-submenu"
        @mouseenter="openSubmenu('turnInto')"
        @mouseleave="scheduleSubmenuClose"
      >
        <ArrowRightLeft :size="14" />
        <span>{{ $t('editor.dragHandle.turnInto') }}</span>
        <ChevronRight :size="14" class="menu-arrow" />

        <div
          v-if="activeSubmenu === 'turnInto'"
          class="submenu"
          @mouseenter="cancelSubmenuClose"
          @mouseleave="scheduleSubmenuClose"
        >
          <div class="submenu-scroll-area">
            <div class="menu-label">{{ $t('editor.dragHandle.basicBlocks') }}</div>
            <div class="menu-item" @click="setNode('paragraph')">
              <Type :size="14" />
              <span>{{ $t('commands.groups.text') }}</span>
            </div>
            <div class="menu-item" @click="setNode('heading', { level: 1 })">
              <Heading1 :size="14" />
              <span>{{ $t('toolbar.heading1') }}</span>
            </div>
            <div class="menu-item" @click="setNode('heading', { level: 2 })">
              <Heading2 :size="14" />
              <span>{{ $t('toolbar.heading2') }}</span>
            </div>
            <div class="menu-item" @click="setNode('heading', { level: 3 })">
              <Heading3 :size="14" />
              <span>{{ $t('toolbar.heading3') }}</span>
            </div>
            <div class="menu-item" @click="toggleList('bulletList')">
              <List :size="14" />
              <span>{{ $t('toolbar.bulletList') }}</span>
            </div>
            <div class="menu-item" @click="toggleList('orderedList')">
              <ListOrdered :size="14" />
              <span>{{ $t('toolbar.orderedList') }}</span>
            </div>
            <div class="menu-item" @click="toggleList('taskList')">
              <ListTodo :size="14" />
              <span>{{ $t('toolbar.taskList') }}</span>
            </div>
            <div class="menu-item" @click="setCallout">
              <Lightbulb :size="14" />
              <span>{{ $t('toolbar.callout') }}</span>
            </div>
            <div class="menu-item" @click="setNode('blockquote')">
              <Quote :size="14" />
              <span>{{ $t('toolbar.blockquote') }}</span>
            </div>
            <div class="menu-item" @click="setNode('codeBlock')">
              <Code2 :size="14" />
              <span>{{ $t('toolbar.codeBlock') }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="menu-item" @click="clearFormatting">
        <RemoveFormatting :size="14" />
        <span>{{ $t('editor.dragHandle.clearFormatting') }}</span>
      </div>
    </div>

    <div class="divider"></div>

    <div class="menu-group">
      <div class="menu-item" @click="copyToClipboard">
        <Clipboard :size="14" />
        <span>{{ $t('editor.dragHandle.copyClipboard') }}</span>
      </div>
      <div class="menu-item" @click="copyAnchorLink">
        <Link2 :size="14" />
        <span>{{ $t('editor.dragHandle.copyLink') }}</span>
      </div>
    </div>

    <div class="divider"></div>

    <div class="menu-group">
      <div
        class="menu-item has-submenu"
        @mouseenter="openSubmenu('color')"
        @mouseleave="scheduleSubmenuClose"
      >
        <Palette :size="14" />
        <span>{{ $t('editor.dragHandle.color') }}</span>
        <ChevronRight :size="14" class="menu-arrow" />

        <div
          v-if="activeSubmenu === 'color'"
          class="submenu color-submenu"
          @mouseenter="cancelSubmenuClose"
          @mouseleave="scheduleSubmenuClose"
        >
          <div class="submenu-scroll-area">
            <div class="menu-label">{{ $t('editor.dragHandle.textColor') }}</div>
            <div
              v-for="color in colors"
              :key="'text-'+color.name"
              class="menu-item"
              @click="applyColor(color.value, 'text')"
            >
              <div class="color-preview" :style="{ color: color.value === 'inherit' ? 'var(--app-text-primary)' : color.value }">A</div>
              <span>{{ color.label }}</span>
            </div>

            <div class="menu-label">{{ $t('editor.dragHandle.bgColor') }}</div>
            <div
              v-for="color in colors"
              :key="'bg-'+color.name"
              class="menu-item"
              @click="applyColor(color.value, 'background')"
            >
              <div class="color-preview-bg" :style="{ backgroundColor: color.value === 'inherit' ? 'transparent' : color.value }"></div>
              <span>{{ color.label }} {{ $t('editor.dragHandle.backgroundSuffix') }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, nextTick, onMounted, onBeforeUnmount, type StyleValue } from 'vue'
import { Editor } from '@tiptap/vue-3'
import { NodeSelection } from '@tiptap/pm/state'
import {
  GripVertical, Trash2, Copy, Type,
  Heading1, Heading2, Heading3,
  List, ListOrdered, ListTodo,
  Lightbulb, Palette, ChevronRight,
  ArrowRightLeft, Clipboard, Code2, Quote, Plus,
  RemoveFormatting, Link2
} from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import {
  applyEditorBackgroundColor,
  applyEditorTextColor,
} from '../../commands/editor-format-commands'

const props = defineProps<{
  editor: Editor
  nodePos: number | null
}>()

const { t } = useI18n()
const emit = defineEmits<{
  (e: 'menu-state', isOpen: boolean): void
}>()

const showMenu = ref(false)
const handleRef = ref<HTMLElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const activeSubmenu = ref<null | 'color' | 'turnInto'>(null)
const menuPlacement = ref<'top' | 'bottom'>('bottom')
const menuPosition = ref({
  top: 0,
  left: 0,
  maxHeight: 400,
})
const MENU_GAP = 8
const MENU_VIEWPORT_PADDING = 12
const SUBMENU_CLOSE_DELAY = 120

const lastValidNodePos = ref<number | null>(null)

let submenuCloseTimer: ReturnType<typeof setTimeout> | null = null

function openSubmenu(name: 'color' | 'turnInto') {
  cancelSubmenuClose()
  activeSubmenu.value = name
}

function scheduleSubmenuClose() {
  cancelSubmenuClose()
  if (activeSubmenu.value) {
    submenuCloseTimer = setTimeout(() => {
      submenuCloseTimer = null
      activeSubmenu.value = null
    }, SUBMENU_CLOSE_DELAY)
  }
}

function cancelSubmenuClose() {
  if (submenuCloseTimer) { clearTimeout(submenuCloseTimer); submenuCloseTimer = null }
}

function clearSubmenuTimers() {
  cancelSubmenuClose()
}

watch(() => props.nodePos, (val) => {
  if (val !== null) {
    lastValidNodePos.value = val
  } else if (showMenu.value) {
    // Close menu when node position becomes invalid
    closeMenu()
  }
}, { immediate: true })

const addBlockBelow = (e: MouseEvent) => {
  const posToUse = props.nodePos ?? lastValidNodePos.value
  if (posToUse === null) {
    return
  }
  
  const node = props.editor.state.doc.nodeAt(posToUse)
  if (!node) {
    console.warn('[DragHandle] node not found at pos', posToUse)
    return
  }

  const pos = posToUse + node.nodeSize
  
  props.editor.chain()
    .insertContentAt(pos, { type: 'paragraph' })
    .setTextSelection(pos + 1) // Cursor inside the new paragraph
    .insertContent('/')
    .run()
}

const colors = computed(() => [
  { name: 'Default', value: 'inherit', label: t('editor.color.default') },
  { name: 'Gray', value: '#9b9a97', label: t('editor.color.gray') },
  { name: 'Brown', value: '#64473a', label: t('editor.color.brown') },
  { name: 'Orange', value: '#d9730d', label: t('editor.color.orange') },
  { name: 'Yellow', value: '#dfab01', label: t('editor.color.yellow') },
  { name: 'Green', value: '#0f7b6c', label: t('editor.color.green') },
  { name: 'Blue', value: '#0b6e99', label: t('editor.color.blue') },
  { name: 'Purple', value: '#6940a5', label: t('editor.color.purple') },
  { name: 'Pink', value: '#ad1a72', label: t('editor.color.pink') },
  { name: 'Red', value: '#e03e3e', label: t('editor.color.red') },
])

watch(showMenu, (val) => {
  emit('menu-state', val)
  if (!val) {
    activeSubmenu.value = null
    clearSubmenuTimers()
    return
  }

  nextTick(() => {
    updateMenuPosition()
  })
})

const updateMenuPosition = () => {
  if (!showMenu.value || !handleRef.value) return

  const triggerRect = handleRef.value.getBoundingClientRect()
  const menuWidth = menuRef.value?.offsetWidth || 240
  const naturalMenuHeight = menuRef.value?.offsetHeight || 320
  const spaceBelow = window.innerHeight - triggerRect.bottom - MENU_VIEWPORT_PADDING
  const spaceAbove = triggerRect.top - MENU_VIEWPORT_PADDING
  const shouldOpenUp = spaceBelow < Math.min(naturalMenuHeight + MENU_GAP, 240) && spaceAbove > spaceBelow
  const availableHeight = shouldOpenUp ? spaceAbove : spaceBelow
  const maxHeight = Math.max(180, availableHeight - MENU_GAP)
  const renderedHeight = Math.min(naturalMenuHeight, maxHeight)

  let left = triggerRect.left
  left = Math.max(MENU_VIEWPORT_PADDING, Math.min(left, window.innerWidth - menuWidth - MENU_VIEWPORT_PADDING))

  let top = shouldOpenUp
    ? triggerRect.top - renderedHeight - MENU_GAP
    : triggerRect.bottom + MENU_GAP

  top = Math.max(
    MENU_VIEWPORT_PADDING,
    Math.min(top, window.innerHeight - renderedHeight - MENU_VIEWPORT_PADDING),
  )

  menuPlacement.value = shouldOpenUp ? 'top' : 'bottom'
  menuPosition.value = {
    top,
    left,
    maxHeight,
  }
}

const handleWindowPointerDown = (event: MouseEvent) => {
  const target = event.target as Node | null
  if (!target) return
  if (menuRef.value?.contains(target) || handleRef.value?.contains(target)) return
  if (showMenu.value) {
    closeMenu()
  }
}

const handleWindowLayoutChange = () => {
  if (!showMenu.value) return
  updateMenuPosition()
}

onMounted(() => {
  window.addEventListener('mousedown', handleWindowPointerDown, true)
  window.addEventListener('resize', handleWindowLayoutChange)
  window.addEventListener('scroll', handleWindowLayoutChange, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('mousedown', handleWindowPointerDown, true)
  window.removeEventListener('resize', handleWindowLayoutChange)
  window.removeEventListener('scroll', handleWindowLayoutChange, true)
  clearSubmenuTimers()
})

const menuStyle = computed<StyleValue>(() => ({
  position: 'fixed',
  top: `${menuPosition.value.top}px`,
  left: `${menuPosition.value.left}px`,
  maxHeight: `${menuPosition.value.maxHeight}px`,
  overflow: 'visible',
}))

const submenuOpensLeft = computed(() => {
  const menuWidth = menuRef.value?.offsetWidth || 240
  const submenuWidth = 220
  return menuPosition.value.left + menuWidth + submenuWidth + MENU_VIEWPORT_PADDING > window.innerWidth
})

const onClick = (e: MouseEvent) => {
  e.stopPropagation()
  showMenu.value = !showMenu.value
}

const closeMenu = () => {
  showMenu.value = false
  activeSubmenu.value = null
  clearSubmenuTimers()
}

const deleteBlock = () => {
  if (props.nodePos === null) return
  const transaction = props.editor.state.tr.setSelection(NodeSelection.create(props.editor.state.doc, props.nodePos)).deleteSelection()
  props.editor.view.dispatch(transaction)
  closeMenu()
}

const duplicateBlock = () => {
    if (props.nodePos === null) {
      return
    }
  const node = props.editor.state.doc.nodeAt(props.nodePos)
  if (!node) return
  
  const transaction = props.editor.state.tr.insert(props.nodePos + node.nodeSize, node)
  props.editor.view.dispatch(transaction)
  closeMenu()
}

const copyToClipboard = () => {
  if (props.nodePos === null) return
  const node = props.editor.state.doc.nodeAt(props.nodePos)
  if (!node) return

  const transaction = props.editor.state.tr.setSelection(NodeSelection.create(props.editor.state.doc, props.nodePos))
  props.editor.view.dispatch(transaction)
  
  setTimeout(() => {
    document.execCommand('copy')
    closeMenu()
  }, 0)
}

const copyAnchorLink = () => {
  // Simple implementation: copy current URL (assuming single doc). 
  // For block linking, we'd need block IDs.
  navigator.clipboard.writeText(window.location.href)
  closeMenu()
}

const clearFormatting = () => {
  if (props.nodePos === null) return
  props.editor.chain().setNodeSelection(props.nodePos).unsetAllMarks().clearNodes().run()
  closeMenu()
}

const setNode = (type: string, attrs = {}) => {
  if (props.nodePos === null) return
  props.editor.chain().setNodeSelection(props.nodePos).setNode(type, attrs).run()
  closeMenu()
}

const toggleList = (type: string) => {
  if (props.nodePos === null) return
  const chain = props.editor.chain().setNodeSelection(props.nodePos)
  
  if (type === 'bulletList') chain.toggleBulletList().run()
  else if (type === 'orderedList') chain.toggleOrderedList().run()
  else if (type === 'taskList') chain.toggleTaskList().run()
  
  closeMenu()
}

const setCallout = () => {
  if (props.nodePos === null) return
  props.editor.chain().setNodeSelection(props.nodePos).setCallout().run()
  closeMenu()
}

const applyColor = (color: string, type: 'text' | 'background') => {
  if (props.nodePos === null) return
  
  const node = props.editor.state.doc.nodeAt(props.nodePos)
  if (!node) return
  
  let from = props.nodePos + 1
  let to = props.nodePos + node.nodeSize - 1
  
  if (node.isTextblock) {
    if (node.content.size === 0) return 
    
    props.editor.chain().setTextSelection({ from, to }).run()
    if (type === 'text') {
      applyEditorTextColor(props.editor, color === 'inherit' ? null : color)
    } else {
      applyEditorBackgroundColor(props.editor, color === 'inherit' ? null : color)
    }
  }
  
  closeMenu()
}

// v-click-outside directive removed

</script>

<style scoped>
.drag-handle-container {
  display: flex;
  align-items: center;
  gap: 4px;
  position: relative;
  padding-right: 4px;
}

.add-btn {
  width: 20px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  color: var(--app-text-muted);
  cursor: pointer;
  transition: all 0.2s;
  opacity: 0; 
  pointer-events: auto;
}

.drag-handle-container:hover .add-btn {
  opacity: 1;
}

.add-btn:hover {
  background-color: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.drag-handle {
  width: 20px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  color: var(--app-text-muted);
  cursor: grab;
  transition: all 0.2s;
  pointer-events: auto;
  position: relative;
}

.drag-handle svg {
  /* 放弃内容拖拽后，图标不参与命中，避免浏览器把 SVG 当作可拖动对象。 */
  pointer-events: none;
}

.drag-handle:hover, .drag-handle.is-active {
  background-color: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.drag-handle:active {
  cursor: grabbing;
}

.handle-menu {
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-popover);
  border-radius: var(--app-radius-lg);
  padding: 4px;
  min-width: 240px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow: visible;
  z-index: 10000;
}

.menu-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  cursor: pointer;
  border-radius: var(--app-radius-sm);
  font-size: 14px;
  color: var(--app-text-primary);
  justify-content: space-between;
  transition: background-color 0.2s;
}

.menu-item > span:not(.shortcut) {
  flex: 1;
}

.shortcut {
  color: var(--app-text-muted);
  font-size: 12px;
}

.menu-item:hover {
  background: var(--app-surface-hover);
}

.menu-item.has-submenu {
  position: relative;
}

.submenu {
  position: absolute;
  left: 100%;
  top: -4px;
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-popover);
  border-radius: var(--app-radius-lg);
  padding: 4px;
  min-width: 200px;
  z-index: 200;
  max-height: 320px;
  overflow-y: auto;
}

.handle-menu.submenu-opens-left .submenu {
  left: auto;
  right: 100%;
}

.menu-label {
  font-size: 11px;
  color: var(--app-text-muted);
  padding: 4px 8px;
  font-weight: 600;
  text-transform: uppercase;
  margin-top: 4px;
  margin-bottom: 2px;
}

.submenu-scroll-area {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.menu-arrow {
  color: var(--app-text-muted);
}

.divider {
  height: 1px;
  background: var(--app-border-soft);
  margin: 4px 0;
}

.color-preview {
  width: 16px;
  height: 16px;
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: bold;
}

.color-preview-bg {
  width: 16px;
  height: 16px;
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border-soft);
}
</style>
