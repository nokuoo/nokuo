<template>
    <div class="editor-preview-container notion-like-editor-wrapper" :class="containerClasses">
        <!-- Presentation Controls -->
        <div v-if="mode === 'presentation'" class="presentation-controls">
            <button class="exit-btn" @click="handleExit" :title="t('editor.exitPresentation')">
                <X class="icon" />
            </button>
        </div>

        <!-- Device Toolbar -->
        <div class="device-toolbar" v-if="mode === 'device'">
            <div class="device-group">
                <button class="device-btn" :class="{ active: previewDevice === 'desktop' }" @click="previewDevice = 'desktop'" :title="t('editor.deviceDesktop')">
                    <Monitor class="icon" />
                </button>
                <button class="device-btn" :class="{ active: previewDevice === 'tablet' }" @click="previewDevice = 'tablet'" :title="t('editor.deviceTablet')">
                    <Tablet class="icon" />
                </button>
                <button class="device-btn" :class="{ active: previewDevice === 'mobile' }" @click="previewDevice = 'mobile'" :title="t('editor.deviceMobile')">
                    <Smartphone class="icon" />
                </button>
            </div>
            
            <div class="device-actions">
                 <button class="exit-btn" @click="$emit('close')" :title="t('common.close')">
                    <X class="icon" />
                </button>
            </div>
        </div>

        <!-- Content Area -->
        <div class="preview-scroll-area">
            <div class="preview-content-wrapper" :class="wrapperClasses">
                 <TiptapEditor 
                    :model-value="content"
                    :editable="false"
                    :full-width="fullWidth"
                    :hide-toolbar="true"
                    class="read-only-editor"
                >
                    <template #header>
                        <div class="notion-like-editor-header">
                             <h1 class="notion-like-title">
                                {{ title }}
                             </h1>
                        </div>
                    </template>
                </TiptapEditor>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Monitor, Tablet, Smartphone, X } from 'lucide-vue-next'
import TiptapEditor from './TiptapEditor.vue'

const props = defineProps<{
    content: string
    title: string
    mode: 'device' | 'presentation'
    fullWidth?: boolean
}>()

const emit = defineEmits(['close'])

const previewDevice = ref<'desktop' | 'tablet' | 'mobile'>('desktop')
const { t } = useI18n()

function handleExit() {
    emit('close')
}

const containerClasses = computed(() => {
    return {
        'is-presentation-mode': props.mode === 'presentation',
        'is-device-mode': props.mode === 'device'
    }
})

const wrapperClasses = computed(() => {
    if (props.mode === 'presentation') return 'presentation-wrapper'
    return previewDevice.value
})
</script>

<style scoped lang="scss">
@use '@/components/editor/editor-title.scss' as *;

.editor-preview-container {
    display: flex;
    flex-direction: column;
    height: 100%;
    width: 100%;
    background-color: var(--app-bg);
    position: relative;
    z-index: 100;
}

.editor-preview-container.is-presentation-mode {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background-color: var(--app-bg);
    z-index: 2000;
}

.preview-scroll-area {
    flex: 1;
    overflow-y: auto;
    padding: 18px 0 24px;
    display: flex;
    justify-content: center;
}

.is-presentation-mode .preview-scroll-area {
    padding: 0;
    display: block; /* Let Tiptap handle centering or layout */
}

/* Device Toolbar */
.device-toolbar {
    height: 48px;
    background-color: color-mix(in srgb, var(--app-surface) 90%, var(--app-bg));
    border-bottom: 1px solid var(--app-border-soft);
    display: flex;
    align-items: center;
    justify-content: space-between; /* Changed to space-between to accommodate exit button */
    padding: 0 16px;
    flex-shrink: 0;
}

.device-group {
    display: flex;
    gap: 8px;
    background-color: var(--app-surface);
    padding: 4px;
    border-radius: var(--app-radius-md);
    border: 1px solid var(--app-border-soft);
    margin: 0 auto; /* Center the group */
}

/* To center the group perfectly while having exit button on right */
.device-toolbar {
    position: relative;
}
.device-group {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
}
.device-actions {
    margin-left: auto;
}

.device-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border: none;
    background: transparent;
    border-radius: var(--app-radius-xs);
    cursor: pointer;
    color: var(--app-text-muted);
    transition: all var(--app-motion-base);
}

.device-btn:hover {
    background-color: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.device-btn.active {
    background-color: var(--app-surface-selected);
    color: var(--app-text-primary);
}

.exit-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: transparent; 
    border: 1px solid transparent;
    color: var(--app-text-muted);
    cursor: pointer;
    transition: all var(--app-motion-base);
}

.exit-btn:hover {
    background: var(--app-surface-hover);
    color: var(--app-text-primary);
}

/* Presentation Controls */
.presentation-controls {
    position: fixed;
    top: 24px;
    right: 24px;
    z-index: 2001;
}

.presentation-controls .exit-btn {
    background: var(--app-surface-elevated);
    border: 1px solid var(--app-border);
}

.presentation-controls .exit-btn:hover {
    background: var(--app-surface-hover);
    transform: scale(1.05);
}

.icon {
    width: 20px;
    height: 20px;
}

/* Wrapper Styles for Device Sizing */
.preview-content-wrapper {
    background-color: transparent;
    box-shadow: none;
    min-height: calc(100vh - 132px);
    transition: width var(--app-motion-slow), max-width var(--app-motion-slow);
    margin-bottom: 40px;
    border: none;
    border-radius: 0;
}

.preview-content-wrapper.desktop {
    width: min(100%, 1280px);
    max-width: calc(100vw - 48px);
}

.preview-content-wrapper.desktop:deep(.read-only-editor.is-full-width) {
    width: min(100%, 1520px);
}

.preview-content-wrapper.tablet {
    width: 768px;
    max-width: calc(100vw - 48px);
}

.preview-content-wrapper.mobile {
    width: 375px;
    max-width: calc(100vw - 32px);
}

.preview-content-wrapper.presentation-wrapper {
    width: 100%;
    max-width: 1280px;
    margin: 0 auto;
    box-shadow: none;
    min-height: 100vh;
    padding-top: 24px;
    border: none;
    border-radius: 0;
    background: transparent;
}

.preview-content-wrapper.presentation-wrapper:deep(.read-only-editor.is-full-width) {
    max-width: 1520px;
}
</style>
