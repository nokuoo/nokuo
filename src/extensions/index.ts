import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { Markdown } from '@tiptap/markdown'
import { TableV3 } from '../components/editor/extensions/table-v3/table-v3'
import { TableCellV3 } from '../components/editor/extensions/table-v3/extensions/table-cell-v3'
import { TableHeaderV3 } from '../components/editor/extensions/table-v3/extensions/table-header-v3'
import { TableRow } from '@tiptap/extension-table-row'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Link from '@tiptap/extension-link'
import { CustomImage } from './CustomImage'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import { Extension } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import Typography from '@tiptap/extension-typography'
import TextAlign from '@tiptap/extension-text-align'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import Underline from '@tiptap/extension-underline'
import { common, createLowlight } from 'lowlight'
import { SecretBlock } from './SecretBlock'
import { CredentialBlock } from './CredentialBlock'
import { ServiceBlock } from './ServiceBlock'
import { AiProviderBlock } from './AiProviderBlock'
import { LinkBlock } from './LinkBlock'
import { DocumentWithVault } from './DocumentWithVault'
import { Paper } from './Paper'
import { Callout } from './Callout'
import { Indent } from './Indent'
import CodeBlockComponent from '../components/editor/nodes/CodeBlockComponent.vue'
import { NodeSelection, Plugin } from '@tiptap/pm/state'
import { keymap } from '@tiptap/pm/keymap'
import BubbleMenu from '@tiptap/extension-bubble-menu'
import FloatingMenu from '@tiptap/extension-floating-menu'
import { SlashCommand } from './SlashCommand'
import { TextStyle } from '@tiptap/extension-text-style'
import { Color } from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import NodeRange from '@tiptap/extension-node-range'
import DropCursor from '@tiptap/extension-dropcursor'
import TableOfContents, {
  getHierarchicalIndexes,
  type TableOfContentsOptions,
} from '@tiptap/extension-table-of-contents'
import Emoji, { gitHubEmojis } from '@tiptap/extension-emoji'
import { TrailingNode } from './TrailingNode'
import { BetterBackspace } from './BetterBackspace'
import Focus from '@tiptap/extension-focus'
import CharacterCount from '@tiptap/extension-character-count'
import { MathBlock } from './MathBlock'
import EmojiSuggestion from './EmojiSuggestion'
import Mention from '@tiptap/extension-mention'
import MentionSuggestion from './MentionSuggestion'
import { ListNormalizationExtension } from '../components/editor/extensions/list-normalization-extension'
import { NodeAlignment } from '../components/editor/extensions/node-alignment-extension'
import { NodeBackground } from '../components/editor/extensions/node-background-extension'
import { UiState } from '../components/editor/extensions/ui-state-extension'

// Only use common languages to improve auto-detection accuracy
const lowlight = createLowlight(common)

// Register 'vue' as an alias for 'xml' to support Vue SFC highlighting
if (common.xml) {
  lowlight.register('vue', common.xml)
}

const buildTocOptions = (toc?: TableOfContentsOptions): TableOfContentsOptions => {
  const options: TableOfContentsOptions = {
    getIndex: getHierarchicalIndexes,
  }

  if (toc?.onUpdate) options.onUpdate = toc.onUpdate
  if (toc?.scrollParent) options.scrollParent = toc.scrollParent
  if (toc?.getId) options.getId = toc.getId
  if (toc?.getLevel) options.getLevel = toc.getLevel
  if (toc?.anchorTypes) options.anchorTypes = toc.anchorTypes

  return options
}

import { FontSize } from './FontSize'
import FontFamily from '@tiptap/extension-font-family'
import { LineHeight } from './LineHeight'
import { ImageUploadNode } from '../components/editor/nodes/image-upload-node/image-upload-node-extension'
import { uploadToS3 } from '../utils/storage'
import { useSettingsStore } from '../stores/settings'
import { t } from '../i18n'

export const getExtensions = (
  placeholder = t('editor.placeholder'),
  options: { toc?: TableOfContentsOptions } = {},
) => [
  // Existing extensions
  FontSize,
  FontFamily,
  LineHeight,
  StarterKit.configure({
    document: false,
    codeBlock: false, // Disable default code block to use lowlight
    dropcursor: false,
    gapcursor: false,
    blockquote: {
      HTMLAttributes: {
        class: 'editor-blockquote',
      },
    },
    code: {
      HTMLAttributes: {
        class: 'editor-inline-code',
      },
    },
  }),
  Markdown.configure({
    transformPastedText: true,
    transformCopiedText: true,
    tightLists: true,
  } as any),
  DocumentWithVault,
  Placeholder.configure({
    placeholder,
  }),
  TableV3.configure({
    resizable: true,
  }),
  TableRow,
  TableHeaderV3,
  TableCellV3,
  TaskList,
  TaskItem.configure({
    nested: true,
  }),
  // Link.configure({
  //   openOnClick: false, // Ctrl+Click to open
  //   HTMLAttributes: {
  //     class: 'editor-link',
  //   },
  // }),
  CustomImage,
  ImageUploadNode.configure({
    upload: async (file: File, onProgress?: (ev: any) => void, signal?: AbortSignal) => {
      const settingsStore = useSettingsStore()
      const config = settingsStore.s3Config
      // Pass the config to uploadToS3
      // NOTE: onProgress and signal are not yet supported by uploadToS3.
      // Progress callback and abort signal require Tauri event-based streaming (future work).
      return await uploadToS3(file, config)
    },
  }),
  CodeBlockLowlight.extend({
    addNodeView() {
      return VueNodeViewRenderer(CodeBlockComponent)
    },
    allowGapCursor: true,
  }).configure({
    lowlight,
  }),
  Typography,
  TextAlign.configure({
    types: ['heading', 'paragraph'],
  }),
  Subscript,
  Superscript,
  // Underline,
  SecretBlock,
  CredentialBlock,
  ServiceBlock,
  AiProviderBlock,
  LinkBlock,
  Paper,
  Callout,
  Indent,
  BubbleMenu,
  FloatingMenu,
  SlashCommand,
  TextStyle,
  Color,
  Highlight.configure({
    multicolor: true,
  }),
  NodeRange,
  DropCursor,
  TableOfContents.configure(buildTocOptions(options.toc)),
  MathBlock,
  Emoji.configure({
    emojis: gitHubEmojis,
    enableEmoticons: true,
    suggestion: EmojiSuggestion,
  }),
  Mention.configure({
    HTMLAttributes: {
      class: 'mention',
    },
    suggestion: MentionSuggestion,
  }),
  ListNormalizationExtension,
  NodeAlignment,
  NodeBackground,
  UiState,
  // TrailingNode,
  BetterBackspace,
  Focus.configure({
    className: 'has-focus',
    mode: 'all',
  }),
  CharacterCount,
  // DragHandle,
]
