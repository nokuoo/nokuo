<template>
  <DialogRoot :open="modelValue" @update:open="emit('update:modelValue', $event)">
    <DialogPortal>
      <DialogOverlay
        class="app-dialog-overlay"
        :class="{ 'is-drawer': placement === 'right' }"
        :style="{ '--app-dialog-z-index': zIndex }"
      />
      <DialogContent
        class="app-dialog-content"
        :class="{ 'is-drawer': placement === 'right' }"
        :style="{ width, '--app-dialog-z-index': zIndex }"
        @interact-outside="handleInteractOutside"
      >
        <div class="app-dialog-shell">
          <div v-if="title || description || showCloseButton" class="app-dialog-header">
            <div class="app-dialog-copy">
              <DialogTitle v-if="title" class="app-dialog-title">{{ title }}</DialogTitle>
              <DialogDescription v-if="description" class="app-dialog-description">
                {{ description }}
              </DialogDescription>
            </div>

            <DialogClose v-if="showCloseButton" as-child>
              <button class="app-dialog-close" type="button" aria-label="关闭对话框">
                <X :size="16" />
              </button>
            </DialogClose>
          </div>

          <div class="app-dialog-body">
            <slot />
          </div>

          <div v-if="$slots.footer" class="app-dialog-footer">
            <slot name="footer" />
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<script setup lang="ts">
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { X } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  description?: string
  width?: string
  zIndex?: number
  closeOnOutside?: boolean
  showCloseButton?: boolean
  /** center = 居中弹窗；right = 右侧抽屉（整屏高，从右侧滑入） */
  placement?: 'center' | 'right'
}>(), {
  title: '',
  description: '',
  width: 'min(720px, calc(100vw - 32px))',
  zIndex: 1210,
  closeOnOutside: true,
  showCloseButton: true,
  placement: 'center',
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

function handleInteractOutside(event: Event) {
  if (!props.closeOnOutside) {
    event.preventDefault()
  }
}
</script>

<style scoped>
.app-dialog-overlay {
  position: fixed;
  inset: 0;
  background: var(--app-overlay);
  backdrop-filter: blur(6px);
  z-index: calc(var(--app-dialog-z-index, 1210) - 10);
}

.app-dialog-content {
  position: fixed;
  top: 50%;
  left: 50%;
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 32px);
  transform: translate(-50%, -50%);
  z-index: var(--app-dialog-z-index, 1210);
  outline: none;
}

/* ===== 右侧抽屉 ===== */
/* 抽屉与配置详情抽屉保持同一套遮罩观感：不加模糊，只压暗 */
.app-dialog-overlay.is-drawer {
  background: color-mix(in srgb, var(--app-overlay) 56%, transparent);
  backdrop-filter: none;
}

.app-dialog-content.is-drawer {
  top: 0;
  right: 0;
  bottom: 0;
  left: auto;
  height: 100%;
  max-height: 100vh;
  max-width: 100vw;
  transform: none;
}

.app-dialog-content.is-drawer[data-state='open'] {
  animation: app-drawer-in var(--app-motion-fast, 0.16s) ease-out;
}

.app-dialog-content.is-drawer .app-dialog-shell {
  height: 100%;
  max-height: 100vh;
  padding: 18px 20px;
  border: 0;
  border-left: 1px solid var(--app-border);
  border-radius: 0;
  box-shadow: var(--app-shadow-modal);
}

@keyframes app-drawer-in {
  from { transform: translateX(24px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}

.app-dialog-shell {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  max-height: calc(100vh - 32px);
  padding: 18px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-xl);
  background: var(--app-surface-elevated);
  box-shadow: var(--app-shadow-modal);
}

.app-dialog-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
}

.app-dialog-copy {
  display: grid;
  gap: var(--app-space-15);
}

.app-dialog-title {
  margin: 0;
  font-size: var(--app-font-lg);
  font-weight: 700;
  color: var(--app-text-primary);
}

.app-dialog-description {
  margin: 0;
  font-size: var(--app-font-sm);
  line-height: 1.5;
  color: var(--app-text-secondary);
}

.app-dialog-close {
  width: var(--app-control-sm);
  height: var(--app-control-sm);
  border: 0;
  border-radius: var(--app-radius-pill);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  flex-shrink: 0;
}

.app-dialog-close:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.app-dialog-close:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.app-dialog-body {
  overflow-y: auto;
}

.app-dialog-content.is-drawer .app-dialog-body {
  flex: 1 1 auto;
  min-height: 0;
}

.app-dialog-footer {
  display: flex;
  justify-content: flex-end;
}
</style>
