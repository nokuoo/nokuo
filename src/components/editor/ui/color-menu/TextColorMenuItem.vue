<template>
  <MenuItem @click="handleColorText">
    <template #default>
      <Button
        component="div"
        data-style="ghost"
        :data-active-state="isActive ? 'on' : 'off'"
      >
        <span class="tiptap-button-color-text" :style="{ color: color.value }">
          <TextColorSmall :size="14" class="tiptap-button-icon" />
        </span>
        <span class="tiptap-button-text">{{ displayLabel }}</span>
      </Button>
    </template>
  </MenuItem>
</template>

<script setup lang="ts">
import { inject, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Editor } from '@tiptap/vue-3'
import { useColorText } from './use-color-actions'
import { useRecentColors } from './use-recent-colors'
import { Button } from '@/components/ui/button'
import { MenuItem } from '@/components/ui/menu'
import { Baseline as TextColorSmall } from 'lucide-vue-next'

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

const { isActive, handleColorText, label } = useColorText({
  editor,
  label: props.color.label,
  textColor: props.color.value,
  onApplied: ({ color, label }) => addRecentColor({ type: 'text', label, value: color }),
})
</script>
