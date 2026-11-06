<template>
  <div class="link-popover-wrapper">
    <button
      ref="triggerRef"
      class="toolbar-btn"
      :class="{ 'is-active': isActive }"
      @click="togglePopover"
      :title="t('editor.link.popover.title')"
    >
      <LinkIcon :size="18" />
    </button>

    <div ref="contentRef" class="popover-content" style="display: none">
      <div class="link-popover-card">
        <div class="input-group">
          <input
            v-model="url"
            type="url"
            :placeholder="t('editor.link.popover.placeholder')"
            class="link-input"
            @keydown.enter.prevent="setLink"
            ref="inputRef"
          />
        </div>
        
        <div class="actions-group">
          <button 
            class="action-btn"
            @click="setLink"
            :disabled="!url && !isActive"
            :title="t('editor.link.popover.apply')"
          >
            <CornerDownLeftIcon :size="16" />
          </button>
          
          <div class="separator"></div>
          
          <button 
            class="action-btn"
            @click="openLink"
            :disabled="!url && !isActive"
            :title="t('editor.link.popover.open')"
          >
            <ExternalLinkIcon :size="16" />
          </button>
          
          <button 
            class="action-btn delete-btn"
            @click="removeLink"
            :disabled="!url && !isActive"
            :title="t('editor.link.popover.remove')"
          >
            <TrashIcon :size="16" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watchEffect, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { Editor } from '@tiptap/vue-3'
import { useFloating, autoUpdate, offset, flip, shift } from '@floating-ui/vue'
import { useOnClickOutside } from '@/hooks/use-on-click-outside'
import { 
  Link as LinkIcon, 
  CornerDownLeft as CornerDownLeftIcon, 
  ExternalLink as ExternalLinkIcon, 
  Trash as TrashIcon 
} from 'lucide-vue-next'

const props = defineProps<{
  editor: Editor
}>()

const { t } = useI18n()
const triggerRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)

const isOpen = ref(false)
const url = ref('')
const isActive = ref(false)

const { floatingStyles } = useFloating(triggerRef, contentRef, {
  placement: 'bottom-start',
  middleware: [offset(4), flip(), shift()],
  whileElementsMounted: autoUpdate,
})

const updateState = () => {
  if (!props.editor) return
  isActive.value = props.editor.isActive('link')
  if (isActive.value) {
    url.value = props.editor.getAttributes('link').href || ''
  } else if (!isOpen.value) {
    url.value = ''
  }
}

// Watch for editor events
watchEffect((onCleanup) => {
  if (!props.editor) return
  
  props.editor.on('selectionUpdate', updateState)
  props.editor.on('update', updateState)
  
  onCleanup(() => {
    props.editor.off('selectionUpdate', updateState)
    props.editor.off('update', updateState)
  })
})

const closePopover = () => {
  isOpen.value = false
}

const togglePopover = () => {
  if (isOpen.value) {
    closePopover()
  } else {
    updateState() // Ensure URL is fresh
    isOpen.value = true
    // Focus input after show
    nextTick(() => {
      inputRef.value?.focus()
    })
  }
}

const setLink = () => {
  if (!props.editor) return
  
  if (url.value === '') {
    props.editor.chain().focus().extendMarkRange('link').unsetLink().run()
  } else {
    props.editor.chain().focus().extendMarkRange('link').setLink({ href: url.value }).run()
  }
  
  closePopover()
}

const removeLink = () => {
  props.editor.chain().focus().extendMarkRange('link').unsetLink().run()
  url.value = ''
  closePopover()
}

const openLink = () => {
  if (url.value) {
    window.open(url.value, '_blank')
    closePopover()
  }
}

useOnClickOutside([contentRef, triggerRef], () => {
  if (isOpen.value) {
    closePopover()
  }
})
</script>

<style scoped>
.toolbar-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--app-text-primary);
  cursor: pointer;
  transition: all 0.2s;
}

.toolbar-btn:hover {
  background: var(--app-surface-hover);
}

.toolbar-btn.is-active {
  background: var(--app-surface-selected);
  color: var(--app-text-primary);
}

/* Popover Styles */
.link-popover-card {
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  border-radius: 8px;
  box-shadow: var(--app-shadow-popover);
  padding: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 320px;
}

.input-group {
  flex: 1;
}

.link-input {
  width: 100%;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 6px 8px;
  font-size: 13px;
  outline: none;
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.link-input:focus {
  border-color: var(--app-accent);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.actions-group {
  display: flex;
  align-items: center;
  gap: 4px;
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  background: transparent;
  border-radius: 4px;
  cursor: pointer;
  color: var(--app-text-secondary);
  transition: background 0.2s;
}

.action-btn:hover:not(:disabled) {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.action-btn.delete-btn:hover:not(:disabled) {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.separator {
  width: 1px;
  height: 20px;
  background: var(--app-border-soft);
  margin: 0 4px;
}
</style>
