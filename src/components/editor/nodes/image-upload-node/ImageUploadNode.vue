<template>
  <node-view-wrapper
    class="tiptap-image-upload"
    tabindex="0"
    @click="handleClick"
  >
    <template v-if="!hasFiles">
      <div
        class="tiptap-image-upload-drag-area"
        :class="{ 'drag-active': isDragActive, 'drag-over': isDragOver }"
        @dragenter.prevent.stop="isDragActive = true"
        @dragleave.prevent.stop="handleDragLeave"
        @dragover.prevent.stop="isDragOver = true"
        @drop.prevent.stop="handleDrop"
      >
        <div class="tiptap-image-upload-dropzone">
          <!-- FileIcon SVG -->
          <svg width="43" height="57" viewBox="0 0 43 57" fill="currentColor" class="tiptap-image-upload-dropzone-rect-primary" xmlns="http://www.w3.org/2000/svg">
            <path d="M0.75 10.75C0.75 5.64137 4.89137 1.5 10 1.5H32.3431C33.2051 1.5 34.0317 1.84241 34.6412 2.4519L40.2981 8.10876C40.9076 8.71825 41.25 9.5449 41.25 10.4069V46.75C41.25 51.8586 37.1086 56 32 56H10C4.89137 56 0.75 51.8586 0.75 46.75V10.75Z" fill="currentColor" fill-opacity="0.11" stroke="currentColor" stroke-width="1.5" />
          </svg>
          <!-- FileCornerIcon SVG -->
          <svg width="10" height="10" class="tiptap-image-upload-dropzone-rect-secondary" viewBox="0 0 10 10" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
            <path d="M0 0.75H0.343146C1.40401 0.75 2.42143 1.17143 3.17157 1.92157L8.82843 7.57843C9.57857 8.32857 10 9.34599 10 10.4069V10.75H4C1.79086 10.75 0 8.95914 0 6.75V0.75Z" fill="currentColor" />
          </svg>
          <div class="tiptap-image-upload-icon-container">
            <UploadCloudIcon />
          </div>
        </div>

        <div class="tiptap-image-upload-content">
          <span class="tiptap-image-upload-text">
            {{ t('editor.uploadNode.instruction') || 'Click or drag and drop' }}
          </span>
          <span class="tiptap-image-upload-subtext">
            {{ t('editor.uploadNode.maxSize', { size: formatFileSize(node.attrs.maxSize) }) || `Max ${formatFileSize(node.attrs.maxSize)}` }}
          </span>
        </div>
      </div>
    </template>

    <div v-else class="tiptap-image-upload-previews">
      <div v-if="fileItems.length > 1" class="tiptap-image-upload-header">
        <span>{{ t('editor.uploadNode.uploading', { count: fileItems.length }) }}</span>
        <Button
          component="button"
          appearance="subdued"
          @click.stop="clearAllFiles"
        >
          {{ t('editor.uploadNode.clearAll') }}
        </Button>
      </div>
      <Card
        v-for="item in fileItems"
        :key="item.id"
        class="tiptap-image-upload-preview"
      >
        <div
          v-if="item.status === 'uploading'"
          class="tiptap-image-upload-progress"
          :style="{ width: `${item.progress}%` }"
        />
        <div class="tiptap-image-upload-preview-content">
          <div class="tiptap-image-upload-file-info">
            <div class="tiptap-image-upload-file-icon">
              <UploadCloudIcon class="tiptap-icon" />
            </div>
            <div class="tiptap-image-upload-details">
              <span class="tiptap-image-upload-text">{{ item.file.name }}</span>
              <span class="tiptap-image-upload-subtext">{{ formatFileSize(item.file.size) }}</span>
            </div>
          </div>
          <div class="tiptap-image-upload-actions">
            <span v-if="item.status === 'uploading'" class="tiptap-image-upload-progress-text">
              {{ Math.round(item.progress) }}%
            </span>
            <Button
              component="button"
              appearance="subdued"
              size="small"
              @click.stop="removeFileItem(item.id)"
            >
              <CloseIcon class="tiptap-button-icon" />
            </Button>
          </div>
        </div>
      </Card>
    </div>

    <input
      ref="inputRef"
      type="file"
      :accept="node.attrs.accept"
      :multiple="node.attrs.limit > 1"
      style="display: none"
      @change="handleChange"
      @click.stop
    />
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { notificationService } from '@/services/notification-service'
import { X as CloseIcon, UploadCloud as UploadCloudIcon } from 'lucide-vue-next'
import { focusNextNode, isValidPosition } from '@/lib/tiptap-utils'
import './image-upload-node.scss'

const { t } = useI18n()

const props = defineProps(nodeViewProps)

interface FileItem {
  id: string
  file: File
  progress: number
  status: 'uploading' | 'success' | 'error'
  url?: string
  abortController?: AbortController
}

const fileItems = ref<FileItem[]>([])
const inputRef = ref<HTMLInputElement | null>(null)
const isDragActive = ref(false)
const isDragOver = ref(false)

const hasFiles = computed(() => fileItems.value.length > 0)

const formatFileSize = (bytes: number) => {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`
}

const handleDragLeave = (e: DragEvent) => {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) {
    isDragActive.value = false
    isDragOver.value = false
  }
}

const handleDrop = (e: DragEvent) => {
  isDragActive.value = false
  isDragOver.value = false
  const files = Array.from(e.dataTransfer?.files || [])
  if (files.length > 0) {
    handleUpload(files)
  }
}

const handleUpload = async (files: File[]) => {
  const { maxSize, limit } = props.node.attrs
  const uploadFn = (props.extension.options as any).upload as (file: File, onProgress: (ev: any) => void, signal: AbortSignal) => Promise<string>

  if (limit && files.length > limit) {
    (props.extension.options as any).onError?.(new Error(t('editor.uploadNode.maxFiles', { limit })))
    return
  }

  const uploadPromises = files.map(async (file) => {
    if (maxSize && file.size > maxSize) {
      (props.extension.options as any).onError?.(new Error(t('editor.uploadNode.sizeExceeded')))
      return null
    }

    const id = Math.random().toString(36).substr(2, 9)
    const abortController = new AbortController()
    const item: FileItem = { id, file, progress: 0, status: 'uploading', abortController }
    fileItems.value.push(item)

    try {
      const url = await uploadFn(file, (ev: any) => {
        const found = fileItems.value.find(i => i.id === id)
        if (found) found.progress = ev.progress
      }, abortController.signal)

      if (url) {
        const found = fileItems.value.find(i => i.id === id)
        if (found) {
          found.status = 'success'
          found.url = url
          found.progress = 100
        }
        return url
      }
    } catch (err) {
      const found = fileItems.value.find(i => i.id === id)
      if (found) found.status = 'error';
      const reason = err instanceof Error ? err.message : String(err)
      notificationService.error(`${t('editor.uploadFailed')}${reason}`);
      (props.extension.options as any).onError?.(err as Error)
    }
    return null
  })

  const urls = await Promise.all(uploadPromises)
  const validUrls = urls.filter(u => u !== null)

  if (validUrls.length > 0) {
    const pos = props.getPos()
    if (isValidPosition(props.editor, pos)) {
      const imageNodes = validUrls.map((url, idx) => {
        const file = files[idx]
        const name = file?.name.replace(/\.[^/.]+$/, "") || "image"
        return {
          type: props.extension.options.type || 'image',
          attrs: { src: url, alt: name, title: name }
        }
      })

      props.editor.chain().focus()
        .deleteRange({ from: pos, to: pos + props.node.nodeSize })
        .insertContentAt(pos, imageNodes)
        .run()
      
      focusNextNode(props.editor)
    }
  }
}

const handleChange = (e: Event) => {
  const files = (e.target as HTMLInputElement).files
  if (files) handleUpload(Array.from(files))
}

const handleClick = () => {
  if (inputRef.value && !hasFiles.value) {
    inputRef.value.click()
  }
}

const removeFileItem = (id: string) => {
  const idx = fileItems.value.findIndex(i => i.id === id)
  if (idx !== -1) {
    fileItems.value[idx].abortController?.abort()
    fileItems.value.splice(idx, 1)
  }
}

const clearAllFiles = () => {
  fileItems.value.forEach(i => i.abortController?.abort())
  fileItems.value = []
}
</script>
