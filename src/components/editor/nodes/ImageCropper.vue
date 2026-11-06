<template>
  <div class="image-cropper-overlay">
    <div class="image-cropper-container">
      <div class="cropper-wrapper">
        <img ref="imageRef" :src="src" class="cropper-image" crossorigin="anonymous" />
      </div>
      <div class="cropper-toolbar">
        <button class="btn-cancel" @click="$emit('cancel')">取消</button>
        <button class="btn-confirm" @click="handleConfirm">确认裁剪</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import Cropper from 'cropperjs'
import 'cropperjs/dist/cropper.css'

const props = defineProps<{
  src: string
}>()

const emit = defineEmits<{
  (e: 'confirm', blob: Blob): void
  (e: 'cancel'): void
}>()

const imageRef = ref<HTMLImageElement | null>(null)
let cropper: Cropper | null = null

onMounted(() => {
  if (imageRef.value) {
    // Ensure image is loaded before initializing cropper
    if (imageRef.value.complete) {
      initCropper()
    } else {
      imageRef.value.addEventListener('load', initCropper)
    }
  }
})

const initCropper = () => {
  if (!imageRef.value) return
  
  cropper = new Cropper(imageRef.value, {
    viewMode: 1,
    dragMode: 'move',
    aspectRatio: NaN,
    autoCropArea: 0.8,
    restore: false,
    modal: true,
    guides: true,
    center: true,
    highlight: false,
    cropBoxMovable: true,
    cropBoxResizable: true,
    toggleDragModeOnDblclick: false,
    background: true,
  })
}

onBeforeUnmount(() => {
  if (cropper) {
    cropper.destroy()
  }
})

const handleConfirm = () => {
  if (cropper) {
    cropper.getCroppedCanvas().toBlob((blob) => {
      if (blob) {
        emit('confirm', blob)
      }
    }, 'image/jpeg', 0.9) // Default to jpeg 90% quality
  }
}
</script>

<style scoped>
.image-cropper-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: var(--app-overlay);
  z-index: 9999;
  display: flex;
  justify-content: center;
  align-items: center;
}

.image-cropper-container {
  background: var(--app-surface);
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  width: 800px;
  max-width: 90vw;
  height: 600px;
  max-height: 90vh;
  box-shadow: var(--app-shadow-modal);
  border: 1px solid var(--app-border);
}

.cropper-wrapper {
  flex: 1;
  background: var(--app-surface-muted);
  overflow: hidden;
  position: relative;
}

.cropper-image {
  display: block;
  max-width: 100%;
}

.cropper-toolbar {
  height: 60px;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  padding: 0 24px;
  gap: 12px;
  border-top: 1px solid var(--app-border-soft);
  background: var(--app-surface);
}

.btn-cancel {
  padding: 8px 16px;
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
  color: var(--app-text-primary);
}

.btn-cancel:hover {
  background: var(--app-surface-hover);
}

.btn-confirm {
  padding: 8px 16px;
  border: 1px solid var(--app-accent);
  background: var(--app-accent);
  color: var(--app-text-inverse);
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
}

.btn-confirm:hover {
  background: var(--app-accent-strong);
}
</style>
