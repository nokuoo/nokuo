<template>
  <div class="preview-root">
    <div v-if="!props.capture" class="preview-banner">
      <strong>{{ t('devWorkspace.previewBanner.title') }}</strong>
      <span>{{ t('devWorkspace.previewBanner.description') }}</span>
      <button type="button" @click="resetPreview">{{ t('devWorkspace.previewBanner.reset') }}</button>
    </div>
    <DevWorkspaceView v-if="ready" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeMount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import DevWorkspaceView from './DevWorkspaceView.vue'
import { useDevWorkspaceStore } from '@/stores/devWorkspace'

const store = useDevWorkspaceStore()
const ready = ref(false)
const props = defineProps<{ capture?: boolean; scene?: string; lang?: string }>()
const i18n = useI18n()
const { t } = i18n

onBeforeMount(async () => {
  if ((props.lang === 'zh-CN' || props.lang === 'en-US') && 'locale' in i18n && i18n.locale) {
    i18n.locale.value = props.lang
  }
  await store.initMemoryPreview()
  ready.value = true
  if (props.scene && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nokuo-preview-scene', { detail: { scene: props.scene } }))
  }
})

async function resetPreview() {
  await store.initMemoryPreview()
}
</script>

<style scoped>
.preview-root { width: 100%; height: 100%; min-width: 0; display: flex; flex-direction: column; }
.preview-banner { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 0 16px; border-bottom: 1px solid var(--app-border); background: var(--app-warning-soft); color: var(--app-text-secondary); font-size: 12px; }
.preview-banner strong { color: var(--app-text-primary); }
.preview-banner span { flex: 1; }
.preview-banner button { border: 0; background: transparent; color: var(--app-accent); cursor: pointer; }
.preview-root :deep(.workspace-page) { flex: 1; min-height: 0; }
</style>
