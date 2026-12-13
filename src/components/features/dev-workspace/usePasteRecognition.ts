import { computed, ref } from 'vue'
import type { ConfigType } from '@/stores/devWorkspace'
import {
  parsePasteRecognition,
  type PasteRecognitionResult,
} from './paste-recognition'

export function usePasteRecognition(options: {
  isEditMode: () => boolean
  initialType: () => ConfigType | null | undefined
}) {
  const pasteDrawerVisible = ref(false)
  const pasteText = ref('')
  const recognitionResult = ref<PasteRecognitionResult | null>(null)
  const recognitionState = ref<'idle' | 'parsed' | 'empty'>('idle')
  const parsedTargetType = ref<ConfigType | ''>('')

  const initialTargetType = () => options.initialType() || ''

  const pasteTextProxy = computed({
    get: () => pasteText.value,
    set: (value: string) => handlePasteTextChange(value),
  })

  function clearPasteRecognition() {
    pasteText.value = ''
    recognitionResult.value = null
    recognitionState.value = 'idle'
    parsedTargetType.value = ''
  }

  function resetRecognition() {
    recognitionResult.value = null
    recognitionState.value = pasteText.value.trim() ? 'idle' : 'idle'
    parsedTargetType.value = initialTargetType()
  }

  function handlePasteTextChange(value: string) {
    const normalized = value ?? ''
    pasteText.value = normalized
    if (recognitionResult.value && normalized.trim() !== recognitionResult.value.rawText.trim()) {
      recognitionResult.value = null
      recognitionState.value = normalized.trim() ? 'idle' : 'idle'
      parsedTargetType.value = initialTargetType()
    }
  }

  function recognizePaste(text = pasteText.value) {
    const normalized = text.trim()
    if (!normalized) {
      recognitionResult.value = null
      recognitionState.value = 'idle'
      parsedTargetType.value = initialTargetType()
      return null
    }

    const result = parsePasteRecognition(normalized)
    recognitionResult.value = result
    if (!result) {
      recognitionState.value = 'empty'
      parsedTargetType.value = initialTargetType()
      return null
    }

    recognitionState.value = 'parsed'
    parsedTargetType.value = initialTargetType() || result.suggestedType
    return result
  }

  function handlePasteCapture(event: ClipboardEvent) {
    if (options.isEditMode()) return

    const text = event.clipboardData?.getData('text/plain') || ''
    if (!text.trim()) return

    event.preventDefault()
    handlePasteTextChange(text)
    recognizePaste(text)
  }

  function setRecognitionResult(result: PasteRecognitionResult | null) {
    recognitionResult.value = result
    recognitionState.value = result ? 'parsed' : 'idle'
    if (result) {
      parsedTargetType.value = initialTargetType() || result.suggestedType
    }
  }

  return {
    pasteDrawerVisible,
    pasteText,
    pasteTextProxy,
    recognitionResult,
    recognitionState,
    parsedTargetType,
    clearPasteRecognition,
    resetRecognition,
    handlePasteCapture,
    handlePasteTextChange,
    recognizePaste,
    setRecognitionResult,
  }
}
