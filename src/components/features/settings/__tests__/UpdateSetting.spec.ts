import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import UpdateSetting from '../UpdateSetting.vue'

const updateServiceMock = vi.hoisted(() => ({
  state: {
    availableUpdate: {
      version: '1.0.5',
      date: '2026-06-30T09:55:57.359Z',
      body: 'Nokuo 1.0.5',
    },
    isChecking: false,
    isDownloading: false,
    statusMessage: '',
    statusTone: '',
  },
  downloadPercent: {
    value: 0,
  },
  checkForUpdate: vi.fn(async () => null),
  downloadAndRestartUpdate: vi.fn(async () => true),
}))

const confirmDialogServiceMock = vi.hoisted(() => ({
  confirm: vi.fn(async () => true),
}))

vi.mock('@/platform/host', () => ({
  host: {
    runtime: {
      hasNativeHost: false,
    },
  },
}))

vi.mock('@/services/update-service', () => ({
  updateService: updateServiceMock,
}))

vi.mock('@/services/confirm-dialog-service', () => ({
  confirmDialogService: confirmDialogServiceMock,
}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      const messages: Record<string, string> = {
        'settings.update.title': 'Update',
        'settings.update.currentVersion': 'Current version',
        'settings.update.loadingVersion': 'Loading',
        'settings.update.checkNow': 'Check now',
        'settings.update.checking': 'Checking',
        'settings.update.availableTitle': `Update ${params?.version ?? ''}`.trim(),
        'settings.update.availableDesc': 'Available',
        'settings.update.remoteVersion': 'Remote',
        'settings.update.releaseDate': 'Date',
        'settings.update.unknownDate': 'Unknown',
        'settings.update.releaseNotes': 'Notes',
        'settings.update.noReleaseNotes': 'None',
        'settings.update.downloadAndRestart': 'Download and restart',
        'settings.update.downloading': 'Downloading',
        'settings.update.installConfirmMessage': 'Install?',
      }
      return messages[key] || key
    },
  }),
}))

describe('UpdateSetting', () => {
  it('uses the shared confirm dialog before starting an update install', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const wrapper = mount(UpdateSetting)

    await flushPromises()
    await wrapper.get('button.app-button--primary').trigger('click')
    await flushPromises()

    expect(confirmDialogServiceMock.confirm).toHaveBeenCalledTimes(1)
    expect(updateServiceMock.downloadAndRestartUpdate).toHaveBeenCalledTimes(1)
    expect(confirmSpy).not.toHaveBeenCalled()
  })
})
