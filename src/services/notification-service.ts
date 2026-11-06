import { reactive } from 'vue'

export type NotificationLevel = 'success' | 'info' | 'warning' | 'error'

export interface NotificationItem {
  id: number
  level: NotificationLevel
  message: string
}

const notifications = reactive<NotificationItem[]>([])
let nextNotificationId = 1

const addNotification = (level: NotificationLevel, message: string) => {
  if (typeof window === 'undefined') return

  const item: NotificationItem = {
    id: nextNotificationId++,
    level,
    message,
  }

  notifications.push(item)

  window.setTimeout(() => {
    notificationService.dismiss(item.id)
  }, level === 'error' ? 7000 : level === 'warning' ? 5200 : 4000)
}

export const notificationService = {
  notifications,

  success(message: string) {
    addNotification('success', message)
  },

  info(message: string) {
    addNotification('info', message)
  },

  warning(message: string) {
    addNotification('warning', message)
  },

  error(message: string) {
    addNotification('error', message)
  },

  dismiss(id: number) {
    const index = notifications.findIndex((item) => item.id === id)
    if (index >= 0) {
      notifications.splice(index, 1)
    }
  },
}
