<template>
  <Menu :placement="placement">
    <slot name="trigger">
      <MenuButton as="div">
        <Button data-style="ghost">
          <PaintBucket :size="16" class="tiptap-button-icon" />
          <span class="tiptap-button-text">{{ label }}</span>
          <Spacer />
          <ChevronRight :size="14" class="tiptap-button-icon" />
        </Button>
      </MenuButton>
    </slot>

    <MenuContent>
      <ComboboxList style="min-width: 15rem;">
        <!-- Recent Colors -->
        <template v-if="isInitialized && recentColors.length > 0">
          <MenuGroup>
            <MenuGroupLabel>{{ t('editor.colorMenu.recent') }}</MenuGroupLabel>
            <RecentColorMenuItem 
              v-for="colorObj in recentColors" 
              :key="colorObj.value + colorObj.type" 
              :color-obj="colorObj" 
            />
            <Separator orientation="horizontal" />
          </MenuGroup>
        </template>

        <!-- Text Colors -->
        <MenuGroup>
          <MenuGroupLabel>{{ t('editor.colorMenu.text') }}</MenuGroupLabel>
          <TextColorMenuItem 
            v-for="textColor in TEXT_COLORS" 
            :key="textColor.value" 
            :color="textColor" 
          />
        </MenuGroup>

        <Separator orientation="horizontal" />

        <!-- Background Colors -->
        <MenuGroup>
          <MenuGroupLabel>{{ t('editor.colorMenu.background') }}</MenuGroupLabel>
          <HighlightColorMenuItem 
            v-for="highlightColor in HIGHLIGHT_COLORS" 
            :key="highlightColor.value" 
            :color="highlightColor" 
          />
        </MenuGroup>
      </ComboboxList>
    </MenuContent>
  </Menu>
</template>

<script setup lang="ts">
import { computed, provide } from 'vue'
import { useI18n } from 'vue-i18n'
import { Editor } from '@tiptap/vue-3'
import { PaintBucket, ChevronRight } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Spacer } from '@/components/ui/spacer'
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuGroup,
  MenuButton,
} from '@/components/ui/menu'
import MenuGroupLabel from '@/components/ui/menu/MenuGroupLabel.vue'
import { ComboboxList } from '@/components/ui/combobox'
import { Separator } from '@/components/ui/separator'

import { TEXT_COLORS, HIGHLIGHT_COLORS } from './constants'
import { useRecentColors } from './use-recent-colors'

import TextColorMenuItem from './TextColorMenuItem.vue'
import HighlightColorMenuItem from './HighlightColorMenuItem.vue'
import RecentColorMenuItem from './RecentColorMenuItem.vue'

const props = withDefaults(defineProps<{
  editor: Editor
  label?: string
  placement?: any
}>(), {
  label: 'Color',
  placement: 'right'
})

const { t } = useI18n()
provide('editor', props.editor)

const { recentColors, isInitialized } = useRecentColors()

const hasColorActions = computed(() => {
  return !!props.editor?.can().setMark('textStyle') ||
    !!props.editor?.can().setMark('highlight') ||
    (props.editor?.can() as any).toggleNodeBackgroundColor?.('yellow')
})
</script>
