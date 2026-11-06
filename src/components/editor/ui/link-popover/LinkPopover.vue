<template>
  <Popover v-model:open="isOpen">
    <PopoverTrigger as-child>
      <Button
        v-if="isVisible"
        type="button"
        data-style="ghost"
        role="button"
        :aria-label="label"
        :tooltip="label"
        :class="{ 'is-active': isActive }"
        :disabled="!canSet"
        v-bind="$attrs"
      >
        <slot>
          <component :is="Icon" class="tiptap-button-icon" />
        </slot>
      </Button>
    </PopoverTrigger>
    <PopoverContent :portal="true">
      <div class="link-popover-inner">
        <h4 class="link-title">{{ isActive ? $t('editor.link.edit') : $t('editor.link.add') }}</h4>
        
        <div class="link-input-wrapper">
          <input
            v-model="url"
            type="url"
            :placeholder="$t('editor.link.placeholder')"
            class="link-input"
            @keydown.enter="handleSetLink"
            ref="inputRef"
          />
        </div>

        <div class="link-actions">
          <Button
            v-if="isActive"
            size="small"
            variant="ghost"
            class="action-btn"
            @click="handleOpenLink"
          >
            {{ $t('editor.link.open') }}
          </Button>
          <Button
            v-if="isActive"
            size="small"
            variant="ghost"
            class="action-btn text-red"
            @click="handleRemoveLink"
          >
            {{ $t('editor.link.remove') }}
          </Button>
          <Button
            size="small"
            class="action-btn primary"
            @click="handleSetLink"
            :disabled="!url"
          >
            {{ isActive ? $t('editor.link.update') : $t('editor.link.save') }}
          </Button>
        </div>
      </div>
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts">
import { ref, nextTick, watch } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { useLinkPopover } from './use-link-popover'

const props = withDefaults(defineProps<{
  editor?: Editor | null
  hideWhenUnavailable?: boolean
}>(), {
  hideWhenUnavailable: false
})

const emit = defineEmits<{
  (e: 'set-link'): void
}>()

const isOpen = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)

const {
  isVisible,
  canSet,
  isActive,
  label,
  Icon,
  url,
  setUrl,
  setLink,
  removeLink,
  openLink,
} = useLinkPopover({
  editor: props.editor,
  hideWhenUnavailable: props.hideWhenUnavailable
})

// Auto focus input when opened
watch(isOpen, (val) => {
  if (val) {
    nextTick(() => {
      inputRef.value?.focus()
    })
  }
})

const handleSetLink = () => {
  setLink()
  isOpen.value = false
  emit('set-link')
}

const handleRemoveLink = () => {
  removeLink()
  isOpen.value = false
}

const handleOpenLink = () => {
  openLink()
}
</script>

<style scoped>
.link-popover-inner {
  width: 320px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.link-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--tt-foreground);
  margin: 0;
}

.link-input-wrapper {
  width: 100%;
}

.link-input {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  font-size: 14px;
  outline: none;
  box-sizing: border-box;
  transition: all 0.2s;
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.link-input:focus {
  border-color: var(--app-border-strong);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.link-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  align-items: center;
  margin-top: 4px;
}

.action-btn {
  font-size: 13px;
}

.text-red {
  color: var(--app-danger);
}
.text-red:hover {
  background-color: var(--app-danger-soft);
  color: var(--app-danger);
}

.tiptap-button-icon {
  width: 16px;
  height: 16px;
}

.is-active {
  background-color: var(--tt-gray-light-a-200);
  color: var(--tt-foreground);
}
</style>
