<template>
  <MenuItem @click="handleColorHighlight">
    <template #default>
      <Button
        component="div"
        data-style="ghost"
        :data-active-state="isActive ? 'on' : 'off'"
      >
        <span
          class="tiptap-button-highlight"
          :style="{ backgroundColor: color.value }"
        />
        <span class="tiptap-button-text">{{ displayLabel }}</span>
      </Button>
    </template>
  </MenuItem>
</template>

<script setup lang="ts">
import { inject, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Editor } from '@tiptap/vue-3'
import { useColorHighlight } from './use-color-actions'
import { useRecentColors } from './use-recent-colors'
import { Button } from '@/components/ui/button'
import { MenuItem } from '@/components/ui/menu'

const props = defineProps<{
  editor?: Editor
  color: { value: string; label: string }
}>()

const injectedEditor = inject('editor') as Editor
const editor = props.editor || injectedEditor
const { addRecentColor } = useRecentColors()
const { t } = useI18n()

const displayLabel = computed(() => {
  return t('editor.color.' + props.color.label.toLowerCase())
})

const { isActive, handleColorHighlight, label } = useColorHighlight({
  editor,
  label: props.color.label,
  highlightColor: props.color.value,
  mode: 'node',
  onApplied: ({ color, label }) => addRecentColor({ type: 'highlight', label, value: color }),
})
</script>
