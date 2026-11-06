<template>
  <node-view-wrapper class="image-node-view" :class="{ 'is-selected': selected }" :style="wrapperStyle">
    
    <!-- 1. Upload/Empty State -->
    <div v-if="!node.attrs.src && fileItems.length === 0" 
       class="upload-placeholder-wrapper" 
       :class="{ 'is-dragover': isDragOver }"
       @dragover.prevent="isDragOver = true"
       @dragleave.prevent="isDragOver = false"
       @drop.prevent="handleDrop"
       @click="triggerFileInput"
    >
      <div class="dropzone-content">
        <div class="dropzone-icon">
           <!-- Composed File Icon -->
           <svg width="43" height="57" viewBox="0 0 43 57" fill="none" xmlns="http://www.w3.org/2000/svg" class="file-icon-bg">
              <path d="M0.75 10.75C0.75 5.64137 4.89137 1.5 10 1.5H32.3431C33.2051 1.5 34.0317 1.84241 34.6412 2.4519L40.2981 8.10876C40.9076 8.71825 41.25 9.5449 41.25 10.4069V46.75C41.25 51.8586 37.1086 56 32 56H10C4.89137 56 0.75 51.8586 0.75 46.75V10.75Z" fill="currentColor" fill-opacity="0.05" stroke="currentColor" stroke-width="1.5"/>
           </svg>
           <svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg" class="file-corner">
              <path d="M0 0.75H0.343146C1.40401 0.75 2.42143 1.17143 3.17157 1.92157L8.82843 7.57843C9.57857 8.32857 10 9.34599 10 10.4069V10.75H4C1.79086 10.75 0 8.95914 0 6.75V0.75Z" fill="currentColor"/>
           </svg>
           <div class="cloud-icon-circle">
             <UploadCloud :size="16" class="cloud-icon" />
           </div>
        </div>

        <div class="text-main">
              <span class="link-text">{{ t('editor.image.clickToUpload') }}</span> {{ t('editor.image.dragAndDrop') }}
           </div>
           <div class="text-sub">
              {{ t('editor.image.maxSize') }}
           </div>
      </div>
      <input type="file" ref="fileInputRef" accept="image/*" multiple class="hidden-input" @change="handleFileSelect" />
    </div>

    <!-- 2. Uploading State (List of files) -->
    <div v-else-if="fileItems.length > 0" class="uploading-list-wrapper">
      <div v-for="item in fileItems" :key="item.id" class="upload-item">
        <!-- Progress Bar Background -->
        <div class="progress-bar-bg" :style="{ width: item.progress + '%' }"></div>
        
        <div class="upload-item-content">
          <div class="file-icon-circle">
            <UploadCloud :size="16" />
          </div>
          <div class="file-info">
            <div class="file-name">{{ item.file.name }}</div>
            <div class="file-size">{{ formatFileSize(item.file.size) }}</div>
          </div>
          <div class="upload-status">
            <span class="percentage" v-if="item.status === 'uploading'">{{ Math.round(item.progress) }}%</span>
            <button class="btn-close" @click.stop="removeFile(item.id)">
              <X :size="14" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 3. Image Display State -->
    <div v-else class="image-wrapper" :style="containerStyle">
      <img
        :src="node.attrs.src"
        :alt="node.attrs.alt"
        :title="node.attrs.title"
        :style="imageStyle"
        class="post-image"
        @click="selectImage"
        draggable="false"
      />
      
      <!-- Cropper Overlay -->
      <ImageCropper 
        v-if="isCropping" 
        :src="node.attrs.src" 
        @cancel="isCropping = false" 
        @confirm="handleCropConfirm" 
      />

      <!-- Resize Handle -->
      <div v-if="selected && editor.isEditable" class="resize-handle" @mousedown.prevent="startResize"></div>

      <!-- Image Toolbar -->
      <div v-if="selected && editor.isEditable" class="image-toolbar">
         <!-- ... (Keep existing toolbar code) ... -->
         <template v-if="activeMenu === 'none'">
          <div class="toolbar-group">
            <button @click="updateAlign('left')" :class="{ active: node.attrs.textAlign === 'left' }" :title="t('editor.image.alignLeft')"><AlignLeftIcon :size="16" /></button>
            <button @click="updateAlign('center')" :class="{ active: node.attrs.textAlign === 'center' }" :title="t('editor.image.alignCenter')"><AlignCenterIcon :size="16" /></button>
            <button @click="updateAlign('right')" :class="{ active: node.attrs.textAlign === 'right' }" :title="t('editor.image.alignRight')"><AlignRightIcon :size="16" /></button>
          </div>
          <div class="divider"></div>
          <div class="toolbar-group">
            <button @click="rotateImage" :title="t('editor.image.rotate')"><RotateCwIcon :size="16" /></button>
            <button @click="isCropping = true" :title="t('editor.image.crop')"><CropIcon :size="16" /></button>
          </div>
          <div class="divider"></div>
          <div class="toolbar-group">
            <button @click="openMenu('size')" :title="t('editor.image.size')"><ScalingIcon :size="16" /><span class="btn-text">{{ t('editor.image.size') }}</span></button>
          </div>
          <div class="divider"></div>
          <div class="toolbar-group">
            <button @click="openMenu('link')" :class="{ active: !!node.attrs.href }" :title="t('editor.image.link')"><LinkIcon :size="16" /></button>
            <button v-if="node.attrs.href" @click="openLink(node.attrs.href)" :title="t('editor.image.openLink')" class="btn-open-link"><ExternalLinkIcon :size="16" /></button>
            <button @click="openMenu('alt')" :class="{ active: !!node.attrs.alt }" :title="t('editor.image.captionAlt')"><TypeIcon :size="16" /><span class="btn-text">{{ t('editor.image.caption') }}</span></button>
          </div>
        </template>

        <!-- Submenus (Keep exactly as before) -->
        <template v-else-if="activeMenu === 'size'">
            <div class="size-menu">
                <div class="menu-header"><span class="menu-title">{{ t('editor.image.sizeMenuTitle') }}</span><button @click="closeMenu" class="btn-close-sm"><XIcon :size="14" /></button></div>
                <div class="size-inputs-row">
              <div class="size-input-wrapper"><span class="label">{{ t('editor.image.widthLabel') }}</span><input v-model="tempWidth" class="size-input" @keyup.enter="applySize" :placeholder="t('editor.image.auto')" /></div>
              <div class="size-input-wrapper"><span class="label">{{ t('editor.image.heightLabel') }}</span><input v-model="tempHeight" class="size-input" @keyup.enter="applySize" :placeholder="t('editor.image.auto')" /></div>
                </div>
                <div class="size-presets">
              <button @click="setSizePercent(25)">{{ t('editor.image.preset25') }}</button><button @click="setSizePercent(50)">{{ t('editor.image.preset50') }}</button><button @click="setSizePercent(75)">{{ t('editor.image.preset75') }}</button><button @click="setSizePercent(100)">{{ t('editor.image.preset100') }}</button>
                </div>
            <div class="menu-actions"><button @click="applySize" class="btn-primary-block">{{ t('editor.image.apply') }}</button></div>
          </div>
        </template>
        <template v-else-if="activeMenu === 'link'">
          <div class="toolbar-input-group">
            <input v-model="tempHref" :placeholder="t('editor.image.linkPlaceholder')" class="toolbar-input wide" @keyup.enter="applyLink" ref="linkInputRef" />
            <button @click="applyLink" class="btn-icon-primary"><CheckIcon :size="14" /></button>
            <button @click="closeMenu" class="btn-icon-close"><XIcon :size="14" /></button>
          </div>
        </template>
        <template v-else-if="activeMenu === 'alt'">
          <div class="toolbar-input-group">
            <input v-model="tempAlt" :placeholder="t('editor.image.captionPlaceholder')" class="toolbar-input wide" @keyup.enter="applyAlt" ref="altInputRef" />
            <button @click="applyAlt" class="btn-icon-primary"><CheckIcon :size="14" /></button>
            <button @click="closeMenu" class="btn-icon-close"><XIcon :size="14" /></button>
          </div>
        </template>
      </div>
    </div>
    
    <!-- Caption Display -->
    <div v-if="node.attrs.title && node.attrs.src" class="image-caption-display">
      {{ node.attrs.title }}
    </div>
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import { 
  AlignLeft as AlignLeftIcon, AlignCenter as AlignCenterIcon, AlignRight as AlignRightIcon,
  Scaling as ScalingIcon, Link as LinkIcon, Type as TypeIcon,
  Check as CheckIcon, X as XIcon, ExternalLink as ExternalLinkIcon,
  UploadCloud, X, RotateCw as RotateCwIcon, Crop as CropIcon
} from 'lucide-vue-next'
import { useEventListener } from '@/hooks/use-event-listener'
import { useSettingsStore } from '@/stores/settings'
import { notificationService } from '@/services/notification-service'
import { uploadToS3 } from '@/utils/storage'
import ImageCropper from './ImageCropper.vue'

const props = defineProps(nodeViewProps)
const { t } = useI18n()

// State
const activeMenu = ref<'none' | 'size' | 'link' | 'alt'>('none')
const isCropping = ref(false)
const tempWidth = ref('')
const tempHeight = ref('')
const tempHref = ref('')
const tempAlt = ref('')
const linkInputRef = ref<HTMLInputElement | null>(null)
const altInputRef = ref<HTMLInputElement | null>(null)

// Upload Logic
const isDragOver = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)
const settingsStore = useSettingsStore()

interface FileItem {
  id: string
  file: File
  progress: number
  status: 'uploading' | 'success' | 'error'
  url?: string
}

const fileItems = ref<FileItem[]>([])

const triggerFileInput = () => {
  fileInputRef.value?.click()
}

const handleFileSelect = async (e: Event) => {
  const files = (e.target as HTMLInputElement).files
  if (files && files.length > 0) {
    await handleUpload(Array.from(files))
  }
}

const handleDrop = async (e: DragEvent) => {
  isDragOver.value = false
  const files = e.dataTransfer?.files
  if (files && files.length > 0) {
    const validFiles = Array.from(files).filter(f => f.type.startsWith('image/'))
    if (validFiles.length > 0) {
      await handleUpload(validFiles)
    }
  }
}

const formatFileSize = (bytes: number) => {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

const removeFile = (id: string) => {
  fileItems.value = fileItems.value.filter(item => item.id !== id)
}

const handleUpload = async (files: File[]) => {
  if (!settingsStore.s3Config.enabled) {
     notificationService.error(t('editor.image.errorConfig'))
     return
  }

  // Limit to 3 files as per UI text
  const filesToUpload = files.slice(0, 3)

  // Add to list
  const newItems: FileItem[] = filesToUpload.map(file => ({
    id: crypto.randomUUID(),
    file,
    progress: 0,
    status: 'uploading'
  }))
  
  fileItems.value.push(...newItems)

  // Process uploads
  const uploadPromises = newItems.map(async (item) => {
    try {
      // Mock progress since uploadToS3 doesn't support progress callback yet
      // In a real app, pass a callback to uploadToS3
      const progressInterval = setInterval(() => {
        if (item.progress < 90) item.progress += 10
      }, 200)

      const url = await uploadToS3(item.file, settingsStore.s3Config)
      
      clearInterval(progressInterval)
      item.progress = 100
      item.status = 'success'
      item.url = url
      return item
    } catch (e) {
      item.status = 'error'
      item.progress = 0
      const reason = e instanceof Error ? e.message : String(e)
      notificationService.error(`${t('editor.image.errorUpload')}${reason}`)
      return item
    }
  })

  await Promise.all(uploadPromises)

  // Collect successful URLs
  const successfulItems = fileItems.value.filter(i => i.status === 'success' && i.url)
  
  if (successfulItems.length > 0) {
    // Replace current node with new image nodes
    // If only 1 file and it's the current one, update attributes
    // If multiple, insert new nodes
    
    const imageNodes = successfulItems.map(item => ({
      type: 'image',
      attrs: {
        src: item.url,
        title: item.file.name.replace(/\.[^/.]+$/, "")
      }
    }))

    // Use a transaction to replace
    const nodePos = (props as any).getPos();
    // Tiptap's getPos() returns the position of the node
    
    // We want to replace the current node (placeholder) with the new nodes
    (props.editor as any).chain()
      .focus()
      .deleteRange({ from: nodePos, to: nodePos + props.node.nodeSize })
      .insertContentAt(nodePos, imageNodes)
      .run()
      
    // Clear list (component will likely be destroyed anyway)
    fileItems.value = []
  }
}

// ... (Keep existing logic for select, menus, resize, etc.) ...
const selectImage = () => { /* ... */ }
const updateAlign = (align: string) => { props.updateAttributes({ textAlign: align }) }

const rotateImage = () => {
  const currentRotation = props.node.attrs.rotation || 0
  props.updateAttributes({ rotation: (currentRotation + 90) % 360 })
}

const handleCropConfirm = async (blob: Blob) => {
  isCropping.value = false
  if (!settingsStore.s3Config.enabled) {
    notificationService.error(t('editor.image.errorConfig'))
    return
  }

  // Convert blob to file
  const file = new File([blob], `cropped-${Date.now()}.jpg`, { type: 'image/jpeg' })
  
  try {
    const url = await uploadToS3(file, settingsStore.s3Config)
    if (url) {
      props.updateAttributes({ 
        src: url,
        rotation: 0 // Reset rotation after crop as the crop tool shows unrotated image usually, or we assume crop resets
      })
    }
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e)
    notificationService.error(`${t('editor.image.errorUpload')}${reason}`)
  }
}

const openLink = (url: string) => { if(url) window.open(url, '_blank') }

// Menu Handlers
const openMenu = async (menu: 'size' | 'link' | 'alt') => {
  activeMenu.value = menu
  if (menu === 'size') {
    let w = props.node.attrs.width || ''
    let h = props.node.attrs.height || 'auto'
    if (w === 'auto') w = ''
    if (h === 'auto') h = ''
    tempWidth.value = w
    tempHeight.value = h
  } else if (menu === 'link') {
    tempHref.value = props.node.attrs.href || ''
    await nextTick()
    linkInputRef.value?.focus()
  } else if (menu === 'alt') {
    tempAlt.value = props.node.attrs.title || props.node.attrs.alt || ''
    await nextTick()
    altInputRef.value?.focus()
  }
}

const closeMenu = () => { activeMenu.value = 'none' }
const setSizePercent = (percent: number) => { tempWidth.value = `${percent}%`; tempHeight.value = 'auto' }
const applySize = () => {
  let w = tempWidth.value.trim(); let h = tempHeight.value.trim()
  const formatSize = (val: string) => { if (!val || val === 'auto') return null; if (/^\d+$/.test(val)) return `${val}px`; return val }
  props.updateAttributes({ width: formatSize(w), height: formatSize(h) }); closeMenu()
}
const applyLink = () => { props.updateAttributes({ href: tempHref.value || null }); closeMenu() }
const applyAlt = () => { props.updateAttributes({ alt: tempAlt.value || null, title: tempAlt.value || null }); closeMenu() }

watch(() => props.selected, (newVal) => { if (!newVal) activeMenu.value = 'none' })

// Resize Logic
const resizeState = ref<{ startX: number, startWidth: number } | null>(null)

const startResize = (event: MouseEvent) => {
  const startX = event.clientX
  const imageElement = (event.target as HTMLElement).parentElement?.querySelector('img')
  if (!imageElement) return
  const startWidth = imageElement.offsetWidth
  resizeState.value = { startX, startWidth }
}

const handleMouseMove = (e: MouseEvent) => {
  if (!resizeState.value) return
  const { startX, startWidth } = resizeState.value
  const currentX = e.clientX
  const diffX = currentX - startX
  const newWidth = startWidth + diffX
  props.updateAttributes({ width: `${newWidth}px`, height: 'auto' })
}

const handleMouseUp = () => {
  resizeState.value = null
}

const resizeTarget = computed(() => resizeState.value ? document : null)
useEventListener('mousemove', handleMouseMove, resizeTarget)
useEventListener('mouseup', handleMouseUp, resizeTarget)

const wrapperStyle = computed(() => {
  const align = props.node.attrs.textAlign || 'center'
  const justify = align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center'
  return {
    display: 'flex',
    justifyContent: justify,
    alignItems: 'center', // 防止可能的拉伸
    width: '100%',
    margin: '1.5rem 0' // 保持垂直间距
  }
})

// 移除 containerStyle 的 inline-block，因为它在 flex item 中没必要，甚至可能干扰
const containerStyle = computed(() => {
  const { width, height } = props.node.attrs
  const style: Record<string, any> = {
    position: 'relative',
    lineHeight: 0,
    flexShrink: 0,
    maxWidth: '100%',
  }
  
  if (width && width !== 'auto') {
    style.width = width
  }
  
  if (height && height !== 'auto') {
    style.height = height
  }
  
  return style
})

const imageStyle = computed(() => {
  const { width, height } = props.node.attrs
  const style: Record<string, any> = {
    maxWidth: '100%',
    borderRadius: '4px',
    cursor: props.node.attrs.href ? 'pointer' : 'default',
  }
  
  if (width && width !== 'auto') {
    style.width = '100%'
  } else {
    style.width = 'auto'
  }
  
  if (height && height !== 'auto') {
    style.height = '100%'
  } else {
    style.height = 'auto'
  }
  
  if (props.node.attrs.rotation) {
    style.transform = `rotate(${props.node.attrs.rotation}deg)`
  }
  
  return style
})
</script>

<style scoped>
.image-node-view {
  display: flex; /* Ensure flex behavior */
  width: 100%;
  margin: 1.5rem 0;
  line-height: 0;
  position: relative;
}

/* 1. Upload Placeholder Styles (Notion-like) */
.upload-placeholder-wrapper {
  width: 100%; /* Ensure full width in flex container */
  border: 1px dashed var(--app-border);
  border-radius: 8px;
  padding: 24px;
  background: var(--app-surface);
  transition: all 0.2s;
  cursor: pointer;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 120px;
  position: relative;
}

.upload-placeholder-wrapper:hover {
  background: var(--app-surface-hover);
  border-color: var(--app-border-strong);
}

.upload-placeholder-wrapper.is-dragover {
  background: var(--app-accent-muted);
  border-color: var(--app-border-strong);
}

.dropzone-content {
  text-align: center;
  color: var(--app-text-primary);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.dropzone-icon {
  position: relative;
  width: 48px;
  height: 64px;
  margin-bottom: 12px;
  color: var(--app-surface-subtle);
}

.file-icon-bg {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  color: var(--app-surface-subtle);
}

.file-corner {
  position: absolute;
  top: 0;
  right: 0;
  color: var(--app-border);
}

.cloud-icon-circle {
  position: absolute;
  bottom: -4px;
  right: -4px;
  width: 24px;
  height: 24px;
  background: var(--app-accent);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--app-text-inverse);
  border: 2px solid var(--app-surface);
}

.text-main {
  font-size: 14px;
  font-weight: 400;
  margin-bottom: 4px;
  color: var(--app-text-primary);
}

.link-text {
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}

.text-sub {
  font-size: 12px;
  color: var(--app-text-muted);
}

.hidden-input {
  display: none;
}

/* 2. Uploading List Styles (Notion-like) */
.uploading-list-wrapper {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  max-width: 600px; /* Optional cap */
}

.upload-item {
  position: relative;
  border: 1px solid var(--app-border-soft);
  border-radius: 8px;
  height: 48px;
  overflow: hidden;
  background: var(--app-surface);
  display: flex;
  align-items: center;
}

.progress-bar-bg {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  background: var(--app-surface-selected);
  z-index: 0;
  transition: width 0.2s ease-out;
}

.upload-item-content {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  width: 100%;
  padding: 0 12px;
  gap: 12px;
}

.file-icon-circle {
  width: 28px;
  height: 28px;
  background: var(--app-accent);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--app-text-inverse);
  flex-shrink: 0;
}

.file-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow: hidden;
}

.file-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--app-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-size {
  font-size: 11px;
  color: var(--app-text-muted);
}

.upload-status {
  display: flex;
  align-items: center;
  gap: 8px;
}

.percentage {
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text-secondary);
}

.btn-close {
  background: none;
  border: none;
  padding: 4px;
  color: var(--app-text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
}

.btn-close:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

/* 3. Existing Image Styles */
.image-wrapper {
  position: relative;
  display: inline-block;
  border-radius: 4px;
}

.is-selected .post-image {
  box-shadow: 0 0 0 2px var(--app-border-strong);
}

.post-image {
  display: block;
  transition: box-shadow 0.15s;
}

.image-toolbar {
  position: absolute;
  top: -48px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  border-radius: 8px;
  box-shadow: var(--app-shadow-popover);
  display: flex;
  align-items: center;
  padding: 4px;
  gap: 2px;
  z-index: 50;
  white-space: nowrap;
}

/* ... (Keep all other existing styles for toolbar, inputs, menus, resize handle) ... */
.toolbar-group {
  display: flex;
  align-items: center;
  gap: 1px;
}

.divider {
  width: 1px;
  height: 16px;
  background: var(--app-border-soft);
  margin: 0 4px;
}

.image-toolbar button {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 6px;
  border: none;
  background: transparent;
  border-radius: 4px;
  cursor: pointer;
  color: var(--app-text-primary);
  min-width: 28px;
  height: 28px;
  font-size: 14px;
  transition: background 0.2s;
}

.image-toolbar button:hover {
  background: var(--app-surface-hover);
}

.image-toolbar button.active {
  background: var(--app-surface-selected);
  color: var(--app-text-primary);
}

.btn-text {
  font-size: 12px;
  margin-left: 4px;
  font-weight: 500;
}

.resize-handle {
  position: absolute;
  bottom: 8px;
  right: 8px;
  width: 8px;
  height: 32px;
  background: var(--app-accent);
  border-radius: 4px;
  cursor: ew-resize;
  z-index: 10;
  border: 1px solid var(--app-surface);
  width: 6px;
  height: 24px;
  bottom: 50%;
  right: -12px;
  transform: translateY(50%);
  background: var(--app-border-strong);
}

.toolbar-input-group {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 4px;
}

.toolbar-input {
  border: 1px solid var(--app-border);
  border-radius: 4px;
  padding: 4px 8px;
  font-size: 13px;
  width: 180px;
  height: 28px;
  outline: none;
  color: var(--app-text-primary);
  background: var(--app-surface);
}

.toolbar-input:focus {
  border-color: var(--app-border-strong);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.size-menu {
  display: flex;
  flex-direction: column;
  padding: 8px;
  gap: 8px;
  background: var(--app-surface);
  border-radius: 6px;
  min-width: 160px;
}

.menu-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.menu-title {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--app-text-muted);
}

.btn-close-sm {
  padding: 2px !important;
  height: 20px !important;
  min-width: 20px !important;
  color: var(--app-text-muted) !important;
}

.size-inputs-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.size-input-wrapper {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
}

.size-input-wrapper .label {
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-muted);
  width: 12px;
}

.size-input {
  width: 100%;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  padding: 2px 6px;
  font-size: 13px;
  height: 26px;
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.size-presets {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr 1fr;
  gap: 4px;
}

.size-presets button {
  font-size: 11px;
  padding: 4px 0;
  background: var(--app-surface-hover);
  border-radius: 4px;
  min-width: auto;
  height: auto;
  color: var(--app-text-primary);
}

.btn-primary-block {
  width: 100%;
  background: var(--app-accent) !important;
  color: var(--app-text-inverse) !important;
  font-weight: 500;
}

.btn-primary-block:hover {
  background: var(--app-accent-strong) !important;
}

.btn-icon-primary {
  color: var(--app-text-secondary) !important;
}

.btn-icon-primary:hover {
  background: var(--app-surface-hover) !important;
}

.btn-icon-close {
  color: var(--app-text-secondary) !important;
}

.btn-icon-close:hover {
  background: var(--app-surface-hover) !important;
  color: var(--app-text-primary) !important;
}

.btn-open-link {
  color: var(--app-text-secondary) !important;
}

.image-caption-display {
  text-align: center;
  font-size: 13px;
  color: var(--app-text-muted);
  margin-top: 6px;
  padding: 0 4px;
}
</style>
