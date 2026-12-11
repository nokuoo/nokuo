import { reactive } from 'vue'

export interface ConfirmDialogOptions {
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'default' | 'danger'
}

interface ConfirmDialogState {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  tone: 'default' | 'danger'
}

const state = reactive<ConfirmDialogState>({
  open: false,
  title: '',
  message: '',
  confirmLabel: '确认',
  cancelLabel: '取消',
  tone: 'default',
})

let resolver: ((value: boolean) => void) | null = null

const finish = (value: boolean) => {
  state.open = false
  const currentResolver = resolver
  resolver = null
  currentResolver?.(value)
}

export const confirmDialogService = {
  state,
  confirm(options: ConfirmDialogOptions | string) {
    if (resolver) {
      finish(false)
    }

    const payload = typeof options === 'string'
      ? { message: options }
      : options

    state.title = payload.title || '请确认操作'
    state.message = payload.message
    state.confirmLabel = payload.confirmLabel || '确认'
    state.cancelLabel = payload.cancelLabel || '取消'
    state.tone = payload.tone || 'default'
    state.open = true

    return new Promise<boolean>((resolve) => {
      resolver = resolve
    })
  },
  accept() {
    finish(true)
  },
  cancel() {
    finish(false)
  },
}
