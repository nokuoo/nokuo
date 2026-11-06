<template>
  <div class="ai-menu-actions">
    <Button
      v-for="action in displayActions"
      :key="action.value"
      size="small"
      data-style="ghost"
      @click="handleAction(action.value)"
    >
      <component v-if="action.icon" :is="action.icon" class="size-4 mr-2" />
      {{ action.label }}
    </Button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Sparkles, Wand2, Languages, MessageSquare } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import './ai-menu-actions.scss'

const { t } = useI18n()

interface Action {
  label: string
  value: string
  icon?: any
}

const props = defineProps<{
  actions?: Action[]
}>()

const emit = defineEmits<{
  'action': [action: string]
}>()

const defaultActions = computed(() => [
  { label: t('editor.ai.improve'), value: 'improve', icon: Sparkles },
  { label: t('editor.ai.fixSpelling'), value: 'fix-grammar', icon: Wand2 },
  { label: t('editor.ai.translate'), value: 'translate', icon: Languages },
  { label: t('editor.ai.simplify'), value: 'simplify', icon: MessageSquare },
])

const displayActions = computed(() => {
  return props.actions || defaultActions.value
})

const handleAction = (action: string) => {
  emit('action', action)
}
</script>
