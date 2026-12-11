<template>
  <nav ref="menuRootRef" class="app-titlebar-menus" :aria-label="t('titlebarMenus.navLabel')" data-window-drag-ignore="true" @mousedown.stop @dblclick="handleDblClick">
    <div v-for="menu in visibleMenus" :key="menu.id" class="titlebar-menu">
      <button
        class="titlebar-menu-trigger"
        :data-testid="`titlebar-menu-${menu.id}`"
        type="button"
        @click="toggleMenu(menu.id)"
      >
        {{ menu.label }}
      </button>
      <div v-if="activeMenu === menu.id" class="titlebar-menu-popover" role="menu">
        <button
          v-for="command in menu.commands"
          :key="command.id"
          class="titlebar-menu-command"
          :data-testid="`titlebar-command-${command.id}`"
          type="button"
          role="menuitem"
          :disabled="Boolean(command.disabled)"
          @click="runCommand(command.id)"
        >
          <span>{{ command.label }}</span>
          <kbd v-if="command.shortcut">{{ command.shortcut }}</kbd>
        </button>
      </div>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@/hooks/use-event-listener'
import { notificationService } from '@/services/notification-service'
import { host } from '@/platform/host'
import { updateService } from '@/services/update-service'

type TitlebarMenuId = 'view' | 'help'
type TitlebarCommand = {
  id: string
  label: string
  shortcut?: string
  disabled?: boolean
}
type TitlebarMenu = {
  id: TitlebarMenuId
  label: string
  commands: TitlebarCommand[]
}

const APP_REPO_URL = 'https://github.com/nokuo/nokuo'
const APP_ABOUT_URL = encodeURI(`${APP_REPO_URL}/src/branch/main/docs/项目说明.md`)
const APP_DOCS_URL = `${APP_REPO_URL}/src/branch/main/docs`
const APP_FEEDBACK_URL = `${APP_REPO_URL}/issues`

const props = defineProps<{
  isLocked: boolean
}>()

const menuRootRef = ref<HTMLElement | null>(null)
const activeMenu = ref<string | null>(null)
const { t } = useI18n()

const buildMenus = (isLocked: boolean): TitlebarMenu[] => {
  const viewMenu: TitlebarMenu = {
    id: 'view',
    label: t('titlebarMenus.view.label'),
    commands: [
      { id: 'reload', label: t('titlebarMenus.view.commands.reload'), shortcut: 'Ctrl+R' },
      ...(isLocked
        ? []
        : [
            { id: 'toggle-devtools', label: t('titlebarMenus.view.commands.devtools'), shortcut: 'Ctrl+Shift+I' },
            { id: 'fullscreen', label: t('titlebarMenus.view.commands.fullscreen'), shortcut: 'F11' },
          ]),
    ],
  }

  const helpMenu: TitlebarMenu = {
    id: 'help',
    label: t('titlebarMenus.help.label'),
    commands: [
      { id: 'open-about', label: t('titlebarMenus.help.commands.about') },
      { id: 'open-docs', label: t('titlebarMenus.help.commands.openDocs') },
      { id: 'open-feedback', label: t('titlebarMenus.help.commands.feedback') },
      { id: 'check-updates', label: t('titlebarMenus.help.commands.checkUpdates') },
    ],
  }

  return [viewMenu, helpMenu]
}

const visibleMenus = computed<TitlebarMenu[]>(() => buildMenus(props.isLocked))

const toggleMenu = (menuId: TitlebarMenuId) => {
  activeMenu.value = activeMenu.value === menuId ? null : menuId
}

const closeMenu = () => {
  activeMenu.value = null
}

const handleDocumentClick = (event: MouseEvent) => {
  const target = event.target as Node | null
  if (!target || menuRootRef.value?.contains(target)) {
    return
  }

  closeMenu()
}

const openAbout = () => {
  void host.window.openUrl(APP_ABOUT_URL)
}

const openDocs = () => {
  void host.window.openUrl(APP_DOCS_URL)
}

const openFeedback = () => {
  void host.window.openUrl(APP_FEEDBACK_URL)
}

const handleUpdateCheck = async () => {
  await updateService.checkForUpdate()
  if (!updateService.hasAvailableUpdate.value) {
    if (updateService.state.statusTone === 'error') {
      notificationService.error(updateService.state.statusMessage || t('titlebarMenus.help.checkUpdatesFailed'))
      return
    }

    notificationService.info(t('titlebarMenus.help.upToDate'))
  }
}

const runCommand = async (command: string) => {
  closeMenu()

  switch (command) {
    case 'open-about':
      openAbout()
      return
    case 'open-docs':
      openDocs()
      return
    case 'open-feedback':
      openFeedback()
      return
    case 'check-updates':
      await handleUpdateCheck()
      return
    default:
      await host.commands.run(command)
  }
}

useEventListener('click', handleDocumentClick, document)

const handleDblClick = () => {
  void host.window.toggleMaximize()
}
</script>
