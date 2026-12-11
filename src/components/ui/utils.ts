import type { InjectionKey, Ref } from 'vue'
import type { Placement } from '@floating-ui/vue'

export interface DropdownMenuContext {
  open: Ref<boolean>
  setOpen: (val: boolean) => void
  toggle: () => void
  close: () => void
  floating: Ref<HTMLElement | null>
  floatingStyles: Ref<any>
  reference: Ref<HTMLElement | null>
}

export const DROPDOWN_MENU_CONTEXT_KEY: InjectionKey<DropdownMenuContext> = Symbol('dropdown-menu-context')

export interface MenuContext {
  open: Ref<boolean>
  setOpen: (val: boolean) => void
  toggle: () => void
  close: () => void
  floating: Ref<HTMLElement | null>
  floatingStyles: Ref<any>
  reference: Ref<HTMLElement | null>
  registerIgnore: (el: HTMLElement) => void
  unregisterIgnore: (el: HTMLElement) => void
}

export const MENU_CONTEXT_KEY: InjectionKey<MenuContext> = Symbol('menu-context')

export interface MenuSubContext {
  open: Ref<boolean>
  toggle: () => void
  openMenu: () => void
  closeMenu: () => void
  cancelClose: () => void
  scheduleClose: (delay: number) => void
  triggerRef: Ref<HTMLElement | null>
  contentRef: Ref<HTMLElement | null>
  floatingStyles: Ref<any>
}

export const MENU_SUB_CONTEXT_KEY: InjectionKey<MenuSubContext> = Symbol('menusub-context')

export interface SidebarContext {
  state: Ref<'expanded' | 'collapsed'>
  toggleSidebar: () => void
  open: Ref<boolean>
  setOpen: (val: boolean) => void
  openMobile: Ref<boolean>
  setOpenMobile: (val: boolean) => void
  isMobile: Ref<boolean>
}

export const SIDEBAR_CONTEXT_KEY: InjectionKey<SidebarContext> = Symbol('sidebarContext')

export interface PopoverContext {
  open: Ref<boolean>
  setOpen: (val: boolean) => void
  toggle: () => void
  reference: Ref<HTMLElement | null>
  floating: Ref<HTMLElement | null>
  floatingStyles: Ref<any>
}

export const POPOVER_CONTEXT_KEY: InjectionKey<PopoverContext> = Symbol('popoverContext')

export interface ToolbarContext {
  registerItem: (el: HTMLElement) => void
  unregisterItem: (el: HTMLElement) => void
}

export const TOOLBAR_CONTEXT_KEY: InjectionKey<ToolbarContext> = Symbol('toolbarContext')

export type ImageLoadingStatus = 'idle' | 'loading' | 'loaded' | 'error'

export interface AvatarContext {
  imageLoadingStatus: Ref<ImageLoadingStatus>
  onImageLoadingStatusChange: (status: ImageLoadingStatus) => void
  size: 'default' | 'sm' | 'lg' | 'xl'
}

export const AVATAR_CONTEXT_KEY: InjectionKey<AvatarContext> = Symbol('avatarContext')
