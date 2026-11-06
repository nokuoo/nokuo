<template>
  <div ref="rootRef" class="emoji-picker">
    <div class="emoji-search">
      <input
        ref="inputRef"
        v-model="query"
        type="text"
        class="emoji-search-input"
        :placeholder="$t('editor.emojiSearch')"
        @keydown.esc="emit('close')"
      />
    </div>

    <div class="emoji-grid" role="list">
      <button
        v-for="item in filtered"
        :key="item.name"
        type="button"
        class="emoji-item"
        :title="`:${item.name}:`"
        @click="select(item.name)"
      >
        <img
          v-if="!item.emoji && item.fallbackImage"
          :src="item.fallbackImage"
          :alt="item.name"
          class="emoji-img"
          draggable="false"
          loading="lazy"
        />
        <span v-else class="emoji-char">{{ item.emoji || '' }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { gitHubEmojis } from '@/data/emojis'

type EmojiItem = (typeof gitHubEmojis)[number] & { fallbackImage?: string }

const props = defineProps<{
  editor: Editor
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'selected', shortcode: string): void
}>()

const rootRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const query = ref('')

const filtered = computed<EmojiItem[]>(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return gitHubEmojis as EmojiItem[]

  return gitHubEmojis.filter((item: EmojiItem) => {
    if (item.name.toLowerCase().includes(q)) return true
    if (item.shortcodes?.some(sc => sc.toLowerCase().includes(q))) return true
    if (item.tags?.some(tag => tag.toLowerCase().includes(q))) return true
    return false
  })
})

const select = (shortcode: string) => {
  (props.editor.chain().focus() as any).setEmoji(shortcode).run()
  emit('selected', shortcode)
  emit('close')
}

onMounted(() => {
  nextTick(() => {
    inputRef.value?.focus()
  })
})
</script>

<style scoped>
.emoji-picker {
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  border-radius: 0.5rem;
  box-shadow: var(--app-shadow-popover);
  width: 20rem;
  max-height: 20rem;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.emoji-search {
  padding: 0.5rem;
  border-bottom: 1px solid var(--app-border-soft);
}

.emoji-search-input {
  width: 100%;
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--app-border);
  border-radius: 0.25rem;
  outline: none;
  font-size: 0.875rem;
}

.emoji-search-input:focus {
  border-color: var(--app-border-strong);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.emoji-grid {
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem;
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 0.25rem;
}

.emoji-item {
  width: 100%;
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  border-radius: 0.25rem;
  cursor: pointer;
  padding: 0;
  font-size: 1.25rem;
}

.emoji-item:hover {
  background-color: var(--app-surface-hover);
}

.emoji-img {
  width: 1.25rem;
  height: 1.25rem;
  object-fit: contain;
}
</style>
