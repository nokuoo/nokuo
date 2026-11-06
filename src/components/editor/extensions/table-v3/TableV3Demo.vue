
<template>
  <div class="table-v3-demo">
    <div class="editor-container" v-if="editor">
      <editor-content :editor="editor" />
      <TableOverlays :editor="editor" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { TableV3 } from './table-v3'
import { TableCellV3 } from './extensions/table-cell-v3'
import { TableHeaderV3 } from './extensions/table-header-v3'
import TableRow from '@tiptap/extension-table-row'
import TextAlign from '@tiptap/extension-text-align'
import { TextStyle } from '@tiptap/extension-text-style'
import { Color } from '@tiptap/extension-color'
import TableOverlays from './TableOverlays.vue'

const editor = useEditor({
  extensions: [
    StarterKit,
    TableV3.configure({
      resizable: true,
    }),
    TableRow,
    TableHeaderV3,
    TableCellV3,
    TextAlign.configure({
      types: ['heading', 'paragraph', 'tableCell', 'tableHeader'],
    }),
    TextStyle,
    Color,
  ],
  content: `
    <h3>Table V3 Refactor Demo</h3>
    <p>Hover over the table to see controls.</p>
    <table>
      <tbody>
        <tr>
          <th>Name</th>
          <th colwidth="120">Description</th>
          <th>Status</th>
        </tr>
        <tr>
          <td>Item 1</td>
          <td colwidth="120">Description 1</td>
          <td>Active</td>
        </tr>
        <tr>
          <td>Item 2</td>
          <td colwidth="120">Description 2</td>
          <td>Inactive</td>
        </tr>
      </tbody>
    </table>
    <p>Try adding columns/rows using the floating + buttons.</p>
  `,
})
</script>

<style lang="scss">
.table-v3-demo {
  padding: 20px;
  
  .editor-container {
    border: 1px solid var(--app-border);
    padding: 20px;
    border-radius: 8px;
    min-height: 400px;
  }

  /* Table styles */
  .ProseMirror table {
    border-collapse: collapse;
    table-layout: fixed;
    width: 100%;
    overflow: hidden;
    border: 1px solid var(--app-border-soft);
    margin: 20px;
  }

  .ProseMirror td,
  .ProseMirror th {
    vertical-align: top;
    box-sizing: border-box;
    position: relative;
    border: 1px solid var(--app-border-soft);
    padding: 7px 9px; /* Notion padding */
    min-width: 100px;
    font-size: 14px;
    line-height: 20px;
    color: var(--app-text-primary);
  }

  /* Header specific styles */
  .ProseMirror th {
    font-weight: 600; /* Slightly bolder for headers */
    background-color: var(--app-surface-muted);
    color: var(--app-text-secondary);
  }

  /* Remove default border from editor container to focus on table */
  .editor-container {
    border: none;
    padding: 0;
  }

  /* Column Selection Border - Refined */
  .ProseMirror .selectedCell {
    /* We use TableOverlays for the selection border and background now */
    background-color: transparent !important; 
    border: 1px solid var(--app-border) !important;
    position: relative;
    z-index: 2; 
  }
  
  /* Hide the pseudo-element overlay we used before in favor of background-color */
  .ProseMirror .selectedCell:after {
    display: none;
  }

  .ProseMirror .column-resize-handle {
    position: absolute;
    right: -2px;
    top: 0;
    bottom: 0;
    width: 4px;
    z-index: 20;
    background-color: var(--app-border-strong);
    opacity: 0; /* Hidden by default */
    pointer-events: none;
    transition: opacity 0.2s;
  }
  
  /* Show resize handle on hover (would need JS to toggle class, or rely on Tiptap's behavior) */
  /* For now, keep it simple or visible when resizing */
  .ProseMirror .resize-cursor {
    cursor: col-resize;
  }

}
</style>
