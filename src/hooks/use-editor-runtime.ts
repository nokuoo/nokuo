import { computed, ref, watch, type Ref, type ComputedRef } from 'vue'
import { useEditor, type Editor } from '@tiptap/vue-3'
import { Extension, type Editor as CoreEditor } from '@tiptap/core'
import { getExtensions } from '@/extensions'
import { useVaultStore } from '@/stores/vault'
import type { EditorProps } from '@tiptap/pm/view'

interface UseEditorRuntimeOptions {
  modelValue: ComputedRef<string | undefined>
  editable: ComputedRef<boolean | undefined>
  placeholder: ComputedRef<string | undefined>
  externalEditor: ComputedRef<Editor | undefined>
  handlePaste: EditorProps['handlePaste']
  handleDrop: EditorProps['handleDrop']
  onTocUpdate: (data: unknown) => void
  scrollContainerRef: Ref<HTMLElement | null>
  bindAiMenuListener: (dom: HTMLElement) => () => void
  onContentUpdate: (editor: CoreEditor, jsonStr?: string) => void
}

function parseContent(content: string) {
  try {
    const json = JSON.parse(content)
    if (json && typeof json === 'object') return json
  } catch {
    // Not JSON, return raw string (Markdown) - Tiptap Markdown extension will handle it
  }
  return content
}

export const useEditorRuntime = (options: UseEditorRuntimeOptions) => {
  const vaultStore = useVaultStore()
  let cleanupAiMenuListener: (() => void) | null = null
  const isExternalMode = Boolean(options.externalEditor.value)

  // Cache the last JSON string emitted by onUpdate — when the parent echoes it
  // back via modelValue we can skip the expensive setContent without doing
  // two full-document JSON.stringify comparisons.
  let lastEmittedJson: string | null = null

  const internalEditor = isExternalMode
    ? ref<Editor | undefined>()
    : useEditor({
    content: parseContent(options.modelValue.value || ''),
    extensions: [
      ...getExtensions(options.placeholder.value, {
        toc: {
          onUpdate: options.onTocUpdate,
          scrollParent: () => options.scrollContainerRef.value ?? window,
        },
      }),
      Extension.create({
        name: 'forceSelectAll',
        addKeyboardShortcuts() {
          return {
            'Mod-a': () => {
              return this.editor.commands.selectAll()
            },
          }
        },
      }),
    ],
    editable: options.editable.value,
    editorProps: {
      attributes: {
        class: 'tiptap codex-editor',
      },
      handleDrop: options.handleDrop,
      handlePaste: options.handlePaste,
    },
    onTransaction: () => {
      // Hide drag handle on typing/selection change
    },
    onSelectionUpdate: () => {
      // maybe hide?
    },
    onUpdate: ({ editor: ed }) => {
      const jsonStr = JSON.stringify(ed.getJSON())
      lastEmittedJson = jsonStr
      options.onContentUpdate(ed, jsonStr)
    },
    onCreate: ({ editor }) => {
      // Check if document has vault settings
      const attrs = editor.state.doc.attrs.vault
      if (attrs?.salt && attrs?.check) {
        void vaultStore.refreshVaultConfig()
      }

      // Listen for AI menu trigger
      cleanupAiMenuListener?.()
      cleanupAiMenuListener = options.bindAiMenuListener(editor.view.dom)
    },
    onDestroy: () => {
      cleanupAiMenuListener?.()
      cleanupAiMenuListener = null
    },
  })

  // Unified editor reference — prefer external editor if provided
  const editor = computed(() => isExternalMode ? options.externalEditor.value : internalEditor.value)

  // 监听外部 modelValue 变化，同步到编辑器
  watch(options.modelValue, (newValue) => {
    if (!editor.value) return

    // Fast-path: if the incoming value matches what we just emitted via
    // onUpdate, this is the parent echoing our own change back.
    // No need for expensive full-document JSON.stringify comparison.
    if (newValue != null && newValue === lastEmittedJson) return

    const content = parseContent(newValue || '')
    editor.value.commands.setContent(content, { emitUpdate: false })
    ;(editor.value.commands as any).updateTableOfContents?.()
  })

  // 监听 editable 变化
  watch(options.editable, (val) => {
    editor.value?.setEditable(val)
  })

  return { editor, parseContent }
}
