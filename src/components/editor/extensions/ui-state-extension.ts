import { Extension } from '@tiptap/core'

export const defaultUiState = {
  aiGenerationIsSelection: false,
  aiGenerationIsLoading: false,
  aiGenerationActive: false,
  aiGenerationHasMessage: false,
  commentInputVisible: false,
  lockDragHandle: false,
  isDragging: false,
}

export const UiState = Extension.create({
  name: "uiState",

  addStorage() {
    return {
      ...defaultUiState,
    }
  },

  addCommands() {
    const createBooleanSetter = (key) => (value) => () => {
      this.storage[key] = value
      return true
    }

    const createToggle = (key, value) => () => () => {
      this.storage[key] = value
      return true
    }

    return {
      aiGenerationSetIsSelection: createBooleanSetter("aiGenerationIsSelection"),
      aiGenerationSetIsLoading: createBooleanSetter("aiGenerationIsLoading"),
      aiGenerationHasMessage: createBooleanSetter("aiGenerationHasMessage"),
      aiGenerationShow: createToggle("aiGenerationActive", true),
      aiGenerationHide: createToggle("aiGenerationActive", false),

      commentInputShow: createToggle("commentInputVisible", true),
      commentInputHide: createToggle("commentInputVisible", false),

      setLockDragHandle: createBooleanSetter("lockDragHandle"),
      setIsDragging: createBooleanSetter("isDragging"),

      resetUiState: () => () => {
        Object.keys(defaultUiState).forEach(key => {
          this.storage[key] = defaultUiState[key]
        })
        return true
      },
    }
  },

  onCreate() {
    Object.keys(defaultUiState).forEach(key => {
      this.storage[key] = defaultUiState[key]
    })
  },
})

export default UiState

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    uiState: {
      aiGenerationSetIsSelection: (value: boolean) => ReturnType
      aiGenerationSetIsLoading: (value: boolean) => ReturnType
      aiGenerationHasMessage: (value: boolean) => ReturnType
      aiGenerationShow: () => ReturnType
      aiGenerationHide: () => ReturnType
      commentInputShow: () => ReturnType
      commentInputHide: () => ReturnType
      setLockDragHandle: (value: boolean) => ReturnType
      setIsDragging: (value: boolean) => ReturnType
      resetUiState: () => ReturnType
    }
  }
}
