<template>
  <node-view-wrapper class="math-block-wrapper" :class="{ 'is-selected': selected }">
    <div class="math-block">
      <div v-if="!isEditing" @click="startEditing" class="math-render" v-html="renderedMath"></div>
      <div v-else class="math-editor">
        <textarea
          ref="textareaRef"
          v-model="latex"
          class="math-input"
          :placeholder="t('editor.math.placeholder')"
          @keydown.enter.stop
          @blur="stopEditing"
        ></textarea>
        <div class="math-preview" v-html="renderedMath"></div>
      </div>
    </div>
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import katex from 'katex'
import 'katex/dist/katex.min.css'

const props = defineProps(nodeViewProps)
const { t } = useI18n()

const isEditing = ref(false)
const textareaRef = ref<HTMLTextAreaElement | null>(null)

const latex = computed({
  get: () => props.node.attrs.latex || '',
  set: (val: string) => props.updateAttributes({ latex: val })
})

const renderedMath = computed(() => {
  try {
    return katex.renderToString(latex.value || 'E = mc^2', {
      throwOnError: false,
      displayMode: true,
      strict: true
    })
  } catch (e) {
    return `<span class="error">${t('editor.math.invalid')}</span>`
  }
})

const startEditing = async () => {
  isEditing.value = true
  await nextTick()
  textareaRef.value?.focus()
}

const stopEditing = () => {
  if (latex.value.trim()) {
    isEditing.value = false
  }
}
</script>

<style scoped>
.math-block-wrapper {
  margin: 1.75rem 0;
  display: flex;
  justify-content: center;
}

.math-block {
  width: 100%;
  max-width: 800px;
  cursor: pointer;
}

.math-render {
  padding: 1rem 1.1rem;
  border-radius: var(--app-radius-lg);
  transition: background 0.2s, box-shadow 0.2s, border-color 0.2s;
  text-align: center;
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-card);
}

.math-render:hover {
  background: var(--app-surface-hover);
  border-color: var(--app-border-strong);
}

.math-editor {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  padding: 1rem;
  box-shadow: var(--app-shadow-popover);
}

.math-input {
  width: 100%;
  min-height: 72px;
  padding: 0.8rem 0.9rem;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  font-family: "JetBrains Mono NL", monospace;
  font-size: 0.92rem;
  line-height: 1.6;
  resize: vertical;
  outline: none;
  background: var(--app-surface);
}

.math-input:focus {
  border-color: var(--app-border-strong);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.math-preview {
  padding: 1rem;
  background: var(--app-surface-muted);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  text-align: center;
  min-height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.is-selected .math-render {
  box-shadow:
    0 0 0 2px var(--app-focus-ring),
    var(--app-shadow-card);
}

:global(.dark) .math-render {
  background: var(--app-surface);
  border-color: var(--app-border);
}

:global(.dark) .math-render:hover {
  border-color: var(--app-border-strong);
}

:global(.dark) .math-editor {
  background: var(--app-surface);
}

:global(.dark) .math-input {
  background: var(--app-surface);
  color: var(--tt-theme-text, #f5f5f5);
}

:global(.dark) .math-preview {
  background: var(--app-surface-muted);
  border-color: var(--app-border-soft);
}
</style>
