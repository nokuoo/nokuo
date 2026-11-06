import { useSettingsStore } from '@/stores/settings'
import { uploadToS3 } from '@/utils/storage'
import { notificationService } from '@/services/notification-service'
import { useI18n } from 'vue-i18n'

export const useEditorMediaUpload = () => {
  const settingsStore = useSettingsStore()
  const { t } = useI18n()

  const isImageFile = (file: File): boolean => {
    return file.type.startsWith('image/') && settingsStore.s3Config.enabled
  }

  const uploadImage = async (file: File): Promise<string | null> => {
    if (!isImageFile(file)) return null
    try {
      return await uploadToS3(file, settingsStore.s3Config)
    } catch (e) {
      console.error(e)
      const reason = e instanceof Error ? e.message : String(e)
      notificationService.error(`${t('editor.uploadFailed')}${reason}`)
      return null
    }
  }

  return { uploadImage, isImageFile }
}
