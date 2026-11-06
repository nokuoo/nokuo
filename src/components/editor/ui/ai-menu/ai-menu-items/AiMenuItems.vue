<template>
  <div class="ai-menu-items">
    <div v-if="showLanguageSelector" class="ai-menu-section">
      <label class="ai-menu-label">{{ t('editor.ai.language') }}</label>
      <AppSelect
        v-model="selectedLanguage"
        :options="languageOptions"
        :placeholder="t('editor.ai.language')"
      />
    </div>

    <div v-if="showToneSelector" class="ai-menu-section">
      <label class="ai-menu-label">{{ t('editor.ai.tone') }}</label>
      <AppSelect
        v-model="selectedTone"
        :options="toneOptions"
        :placeholder="t('editor.ai.tone')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import { SUPPORTED_LANGUAGES, SUPPORTED_TONES } from './ai-menu-items-constants'

const props = withDefaults(defineProps<{
  language?: string
  tone?: string
  showLanguageSelector?: boolean
  showToneSelector?: boolean
}>(), {
  language: 'en',
  tone: 'casual',
  showLanguageSelector: true,
  showToneSelector: true
})

const emit = defineEmits<{
  'change-language': [language: string]
  'change-tone': [tone: string]
}>()

const { t } = useI18n()

const languageOptions = computed(() => {
  return SUPPORTED_LANGUAGES.map((lang) => ({
    label: t('editor.ai.languages.' + lang.value),
    value: lang.value,
  }))
})

const toneOptions = computed(() => {
  return SUPPORTED_TONES.map((tone) => ({
    label: t('editor.ai.tones.' + tone.value),
    value: tone.value,
  }))
})

const selectedLanguage = computed({
  get: () => props.language,
  set: (val: string | number) => emit('change-language', String(val))
})

const selectedTone = computed({
  get: () => props.tone,
  set: (val: string | number) => emit('change-tone', String(val))
})
</script>

<style scoped>
.ai-menu-items {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
}

.ai-menu-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ai-menu-label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--app-text-secondary);
}
</style>
