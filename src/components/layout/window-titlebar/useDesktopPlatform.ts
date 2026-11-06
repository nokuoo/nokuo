import { computed } from 'vue'
import { host } from '@/platform/host'

export type DesktopTitlebarPlatform = 'windows' | 'macos' | 'gnome' | 'browser'

const normalizePlatform = (platform: string): DesktopTitlebarPlatform => {
  if (platform === 'windows' || platform === 'macos' || platform === 'gnome') {
    return platform
  }

  if (platform === 'linux') {
    return 'gnome'
  }

  if (typeof navigator !== 'undefined') {
    const value = `${navigator.platform} ${navigator.userAgent}`.toLowerCase()
    if (value.includes('mac')) return 'macos'
    if (value.includes('win')) return 'windows'
    if (value.includes('linux')) return 'gnome'
  }

  return host.runtime.hasNativeHost ? 'windows' : 'browser'
}

export const useDesktopPlatform = () => {
  return computed(() => normalizePlatform(host.runtime.platform))
}
