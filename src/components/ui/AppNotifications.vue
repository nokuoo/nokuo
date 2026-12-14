<template>
  <div class="notification-stack" aria-live="polite" aria-atomic="true">
    <transition-group name="notification">
      <div
        v-for="item in notificationService.notifications"
        :key="item.id"
        :class="['notification-card', item.level]"
        role="status"
      >
        <div class="notification-body">
          <div class="notification-title">{{ levelTitleMap[item.level] }}</div>
          <div class="notification-message">{{ item.message }}</div>
        </div>
        <button
          type="button"
          class="notification-close"
          aria-label="关闭提示"
          @click="notificationService.dismiss(item.id)"
        >
          ×
        </button>
      </div>
    </transition-group>
  </div>
</template>

<script setup lang="ts">
import { notificationService } from '@/services/notification-service'

const levelTitleMap = {
  success: '操作成功',
  info: '提示',
  warning: '请注意',
  error: '操作失败',
} as const
</script>

<style scoped>
.notification-stack {
  position: fixed;
  top: 18px;
  right: 18px;
  z-index: 3000;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(420px, calc(100vw - 32px));
  pointer-events: none;
}

.notification-card {
  pointer-events: auto;
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 16px;
  border-radius: var(--app-radius-xl);
  border: 1px solid var(--app-border-soft);
  box-shadow: var(--app-shadow-popover);
  background: var(--app-surface);
  backdrop-filter: blur(12px);
}

.notification-card.error {
  border-color: color-mix(in srgb, var(--app-danger) 28%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-surface) 92%, var(--app-danger));
}

.notification-card.success {
  border-color: color-mix(in srgb, var(--app-success) 28%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-surface) 92%, var(--app-success));
}

.notification-card.info {
  border-color: color-mix(in srgb, var(--app-info) 28%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-surface) 92%, var(--app-info));
}

.notification-card.warning {
  border-color: color-mix(in srgb, var(--app-warning) 28%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-surface) 92%, var(--app-warning));
}

.notification-body {
  flex: 1;
  min-width: 0;
}

.notification-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--app-text-primary);
  margin-bottom: 4px;
}

.notification-message {
  font-size: 13px;
  line-height: 1.6;
  color: var(--app-text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
}

.notification-close {
  border: 0;
  background: transparent;
  color: var(--app-text-muted);
  width: 24px;
  height: 24px;
  border-radius: 999px;
  cursor: pointer;
  font-size: 18px;
  line-height: 1;
  flex-shrink: 0;
  transition: background-color var(--app-motion-base), color var(--app-motion-base);
}

.notification-close:hover {
  background: rgba(15, 23, 42, 0.05);
  color: var(--app-text-primary);
}

.notification-close:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.notification-enter-active,
.notification-leave-active {
  transition: all var(--app-motion-base);
}

.notification-enter-from,
.notification-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}

@media (max-width: 720px) {
  .notification-stack {
    top: 12px;
    right: 12px;
    left: 12px;
    width: auto;
  }
}
</style>
