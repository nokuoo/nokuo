<template>
  <aside class="related-config-panel" :class="{ 'is-compact': isCompactLayout }" :aria-label="t('editor.relatedPanel.ariaLabel')">
    <template v-if="!isCompactLayout">
      <RelatedConfigPanelContent
        :entries="props.entries"
        :linked-projects="props.linkedProjects"
        @open-config="emit('open-config', $event)"
        @open-project="emit('open-project', $event)"
      />
    </template>

    <template v-else>
      <Teleport to="body">
        <Transition name="related-config-drawer">
          <div v-if="props.modelValue" class="related-config-compact-layer" @click.self="emit('update:modelValue', false)">
            <aside class="related-config-drawer" role="dialog" aria-modal="true" :aria-label="t('editor.relatedPanel.ariaLabel')">
              <header class="drawer-header">
                <div class="drawer-title">
                  <span class="drawer-kicker">{{ t('editor.relatedPanel.kicker') }}</span>
                  <h2>{{ t('editor.relatedPanel.title') }}</h2>
                </div>
                <button class="drawer-close" type="button" :title="t('common.close')" :aria-label="t('common.close')" @click="emit('update:modelValue', false)">
                  <X :size="16" />
                </button>
              </header>

              <div class="drawer-body">
                <RelatedConfigPanelContent
                  :entries="props.entries"
                  :linked-projects="props.linkedProjects"
                  @open-config="emit('open-config', $event)"
                  @open-project="emit('open-project', $event)"
                />
              </div>
            </aside>
          </div>
        </Transition>
      </Teleport>
    </template>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'
import { useEventListener } from '@/hooks/use-event-listener'
import RelatedConfigPanelContent from './RelatedConfigPanelContent.vue'
import type { ConfigItem } from '@/stores/devWorkspace'

const props = defineProps<{
  modelValue: boolean
  entries: Array<{
    item: ConfigItem
    projectName: string
    ownerLabel: string
  }>
  linkedProjects: Array<{
    linkId: string
    projectId: string
    projectName: string
    relationLabel: string
  }>
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'open-config', item: ConfigItem): void
  (e: 'open-project', projectId: string): void
}>()

const { t } = useI18n()

const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 0)
useEventListener('resize', () => {
  viewportWidth.value = window.innerWidth
}, window)

const isCompactLayout = computed(() => viewportWidth.value > 0 && viewportWidth.value < 1220)
</script>

<style scoped>
.related-config-panel {
  width: 248px;
  min-width: 224px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px 14px 16px;
  border-left: 1px solid var(--app-border-soft);
  background: var(--app-surface);
  color: var(--app-text-primary);
  overflow-y: auto;
}

.related-config-panel.is-compact {
  display: none;
}

.related-config-compact-layer {
  position: fixed;
  inset: 0;
  z-index: 1800;
  background: color-mix(in srgb, var(--app-overlay) 52%, transparent);
}

.related-config-drawer-enter-active,
.related-config-drawer-leave-active {
  transition: opacity var(--app-motion-fast), transform var(--app-motion-fast);
}

.related-config-drawer-enter-from,
.related-config-drawer-leave-to {
  opacity: 0;
  transform: translateX(16px);
}

.related-config-drawer {
  position: fixed;
  top: calc(var(--app-window-titlebar-height, 40px) + 10px);
  right: 10px;
  bottom: 10px;
  width: min(324px, calc(100vw - 20px));
  display: flex;
  flex-direction: column;
  border: 1px solid color-mix(in srgb, var(--app-border-strong) 45%, var(--app-border-soft));
  border-radius: var(--app-radius-xl);
  background: color-mix(in srgb, var(--app-surface) 96%, var(--app-bg));
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.14);
  color: var(--app-text-primary);
  overflow: hidden;
}

.drawer-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 12px 10px;
  border-bottom: 1px solid var(--app-border-soft);
  background: color-mix(in srgb, var(--app-surface) 94%, var(--app-bg));
}

.drawer-title {
  min-width: 0;
  display: grid;
  gap: 2px;
}

.drawer-kicker {
  color: var(--app-text-muted);
  font-size: var(--app-font-2xs);
  font-weight: 600;
  letter-spacing: 0.02em;
}

.drawer-title h2 {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-md);
  line-height: 1.3;
  font-weight: 650;
}

.drawer-close {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
}

.drawer-close:hover {
  border-color: var(--app-border-soft);
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.drawer-body {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.related-project-list--compact,
.related-config-list--compact {
  max-height: none;
  overflow: visible;
}

@media (max-width: 680px) {
  .related-config-drawer {
    top: calc(var(--app-window-titlebar-height, 40px) + 6px);
    right: 6px;
    left: 6px;
    width: auto;
    bottom: 6px;
  }

  .drawer-body {
    padding: 8px 10px 10px;
    gap: 12px;
  }
}
</style>
