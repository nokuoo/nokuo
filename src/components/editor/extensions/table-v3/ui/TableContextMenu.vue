<template>
  <div
    v-if="visible"
    ref="menuRef"
    class="table-v3-menu"
    :class="{ 'submenu-opens-left': submenuOpensLeft }"
    :style="menuStyle"
    @click.stop
  >
    <template v-for="(group, groupIndex) in currentMenuGroups" :key="`group-${menuType}-${groupIndex}`">
      <div class="menu-group">
        <template v-for="(descriptor, descriptorIndex) in group" :key="getDescriptorKey(descriptor, descriptorIndex)">
          <div
            v-if="descriptor.kind === 'action'"
            class="menu-item"
            :class="{ delete: descriptor.tone === 'danger', disabled: isActionDisabled(descriptor.actionId) }"
            @click="$emit('action', descriptor.actionId)"
          >
            <component :is="getIconComponent(descriptor.icon)" class="icon" :size="16" />
            <span>{{ t(descriptor.labelKey) }}</span>
          </div>
          <div
            v-else-if="descriptor.kind === 'submenu'"
            class="menu-item has-submenu"
            @mouseenter="$emit('open-submenu', descriptor.submenuType, $event)"
            @click.stop="$emit('open-submenu', descriptor.submenuType, $event)"
            @mouseleave="$emit('close-submenu')"
          >
            <component :is="getIconComponent(descriptor.icon)" class="icon" :size="16" />
            <span>{{ t(descriptor.labelKey) }}</span>
            <ChevronRight class="icon arrow-right" :size="16" style="margin-left: auto;" />
            <div
              v-if="submenuState.visible && submenuState.type === descriptor.submenuType"
              class="submenu"
              :class="getSubmenuClass(descriptor)"
              @mouseenter="$emit('cancel-close-submenu')"
              @mouseleave="$emit('close-submenu')"
            >
              <div v-if="descriptor.palette" class="color-grid">
                <div
                  v-for="swatch in getPalette(descriptor.palette)"
                  :key="`${descriptor.submenuType}-${swatch.value}`"
                  class="color-option"
                  :style="getSwatchStyle(swatch)"
                  :title="t(swatch.titleKey)"
                  @click.stop="$emit('palette-action', descriptor.submenuType, swatch.value)"
                ></div>
              </div>
              <template v-else>
                <template
                  v-for="(child, childIndex) in descriptor.children ?? []"
                  :key="getDescriptorKey(child, childIndex)"
                >
                  <div
                    v-if="child.kind === 'action'"
                    class="menu-item"
                    :class="{ delete: child.tone === 'danger', disabled: isActionDisabled(child.actionId) }"
                    @click.stop="$emit('action', child.actionId)"
                  >
                    <component :is="getIconComponent(child.icon)" class="icon" :size="16" />
                    <span>{{ t(child.labelKey) }}</span>
                  </div>
                  <div v-else class="menu-separator"></div>
                </template>
              </template>
            </div>
          </div>
          <div v-else class="menu-separator"></div>
        </template>
      </div>
      <div v-if="groupIndex < currentMenuGroups.length - 1" class="menu-separator"></div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch, type Component, type StyleValue } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Trash2,
  ArrowDownAZ, ArrowDownZA, Copy, Eraser, Heading,
  Merge, Split, Palette, Baseline, LayoutTemplate, ChevronRight,
  AlignLeft, AlignCenter, AlignRight,
  ArrowUpToLine, ArrowDownToLine, AlignVerticalJustifyCenter,
  Table as TableIcon, Wrench, ArrowRightCircle, ArrowLeftCircle,
  Rows, Columns, Grid2X2
} from 'lucide-vue-next'
import {
  TABLE_SELECTION_MENU_GROUPS,
  getAxisMenuGroups,
  type TableMenuActionId,
  type TableMenuDescriptor,
  type TableMenuIconToken,
  type TableMenuSubmenuDescriptor,
  type TableMenuSubmenuType,
  type TableMenuType,
} from '../menu/table-menu-descriptors'

interface TableColorSwatch {
  value: string
  swatch: string
  titleKey: string
  bordered?: boolean
}

const props = defineProps({
  visible: { type: Boolean, required: true },
  menuType: { type: String as () => TableMenuType | null, default: null },
  menuStyle: { type: [String, Object, Array] as unknown as () => StyleValue, default: () => ({}) },
  submenuOpensLeft: { type: Boolean, default: false },
  submenuState: {
    type: Object as () => { visible: boolean; type: TableMenuSubmenuType | null },
    required: true,
  },
  isActionDisabled: { type: Function as unknown as () => (actionId: TableMenuActionId) => boolean, required: true },
})

defineEmits<{
  (e: 'action', actionId: TableMenuActionId): void
  (e: 'palette-action', submenuType: TableMenuSubmenuType, value: string): void
  (e: 'open-submenu', type: TableMenuSubmenuType, event?: MouseEvent): void
  (e: 'close-submenu'): void
  (e: 'cancel-close-submenu'): void
}>()

const { t } = useI18n()
const menuRef = ref<HTMLElement | null>(null)
const menuSize = defineModel<{ width: number; height: number }>('menuSize', {
  default: () => ({ width: 160, height: 320 }),
})

// Measure menu DOM size after render so the composable can use it for viewport positioning.
watch(
  () => props.visible,
  async (visible) => {
    if (!visible) return
    await nextTick()
    if (menuRef.value) {
      menuSize.value = {
        width: menuRef.value.offsetWidth || 160,
        height: menuRef.value.offsetHeight || 320,
      }
    }
  },
)

// ── Icon mapping ──
const menuIconComponents: Record<TableMenuIconToken, Component> = {
  eraser: Eraser,
  merge: Merge,
  split: Split,
  grid2x2: Grid2X2,
  palette: Palette,
  baseline: Baseline,
  layout: LayoutTemplate,
  heading: Heading,
  rows: Rows,
  columns: Columns,
  table: TableIcon,
  wrench: Wrench,
  nextCell: ArrowRightCircle,
  previousCell: ArrowLeftCircle,
  moveUp: ArrowUp,
  moveDown: ArrowDown,
  moveLeft: ArrowLeft,
  moveRight: ArrowRight,
  sortAsc: ArrowDownAZ,
  sortDesc: ArrowDownZA,
  duplicate: Copy,
  delete: Trash2,
  addRowBefore: ArrowUp,
  addRowAfter: ArrowDown,
  addColumnBefore: ArrowLeft,
  addColumnAfter: ArrowRight,
  alignLeft: AlignLeft,
  alignCenter: AlignCenter,
  alignRight: AlignRight,
  alignTop: ArrowUpToLine,
  alignMiddle: AlignVerticalJustifyCenter,
  alignBottom: ArrowDownToLine,
}

const getIconComponent = (icon: TableMenuIconToken) => menuIconComponents[icon]

// ── Color palettes ──
const tableBackgroundPalette: TableColorSwatch[] = [
  { value: 'transparent', swatch: 'transparent', titleKey: 'tableMenu.colorNone', bordered: true },
  { value: '#e7e7e5', swatch: '#e7e7e5', titleKey: 'tableMenu.colorGray' },
  { value: '#fff0ef', swatch: '#fff0ef', titleKey: 'tableMenu.colorRed' },
  { value: '#f4eeee', swatch: '#f4eeee', titleKey: 'tableMenu.colorPink' },
  { value: '#eef3fb', swatch: '#eef3fb', titleKey: 'tableMenu.colorIndigo' },
  { value: '#edf4f4', swatch: '#edf4f4', titleKey: 'tableMenu.colorBlue' },
  { value: '#e7f5ed', swatch: '#e7f5ed', titleKey: 'tableMenu.colorGreen' },
  { value: '#fff7df', swatch: '#fff7df', titleKey: 'tableMenu.colorYellow' },
]

const tableTextPalette: TableColorSwatch[] = [
  { value: 'inherit', swatch: 'var(--app-text-primary)', titleKey: 'tableMenu.colorDefault' },
  { value: '#525252', swatch: '#525252', titleKey: 'tableMenu.colorGray' },
  { value: '#b4433d', swatch: '#b4433d', titleKey: 'tableMenu.colorRed' },
  { value: '#9a5767', swatch: '#9a5767', titleKey: 'tableMenu.colorPink' },
  { value: '#3d5f92', swatch: '#3d5f92', titleKey: 'tableMenu.colorIndigo' },
  { value: '#28736f', swatch: '#28736f', titleKey: 'tableMenu.colorBlue' },
  { value: '#25744f', swatch: '#25744f', titleKey: 'tableMenu.colorGreen' },
  { value: '#94630c', swatch: '#94630c', titleKey: 'tableMenu.colorYellow' },
]

const getPalette = (palette: 'background' | 'text') =>
  palette === 'background' ? tableBackgroundPalette : tableTextPalette

const getSwatchStyle = (swatch: TableColorSwatch): StyleValue => ({
  background: swatch.swatch,
  borderColor: swatch.bordered ? 'var(--app-border)' : 'var(--app-border-soft)',
})

const getSubmenuClass = (descriptor: TableMenuSubmenuDescriptor) => ({
  'color-submenu': descriptor.palette !== undefined,
  'align-submenu': descriptor.submenuType === 'align',
})

const getDescriptorKey = (descriptor: TableMenuDescriptor, index: number) => {
  if (descriptor.kind === 'action') return `action-${descriptor.actionId}-${index}`
  if (descriptor.kind === 'submenu') return `submenu-${descriptor.submenuType}-${index}`
  return `separator-${index}`
}

// ── Computed: resolve menu groups from type ──
const currentMenuGroups = computed(() => {
  if (props.menuType === 'selection') return TABLE_SELECTION_MENU_GROUPS
  if (props.menuType === 'row' || props.menuType === 'column') {
    return getAxisMenuGroups(props.menuType)
  }
  return [] as TableMenuDescriptor[][]
})
</script>

<style scoped>
.table-v3-menu {
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-popover);
  border-radius: 6px;
  padding: 4px;
  min-width: 160px;
  font-size: 14px;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC", Roboto, "Helvetica Neue", Arial, sans-serif;
  z-index: 10000;
}

.table-v3-menu .menu-item {
  padding: 6px 12px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--app-text-secondary);
  border-radius: 4px;
  transition: background-color 0.2s;
}

.table-v3-menu .menu-item:hover {
  background-color: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.table-v3-menu .menu-item.delete {
  color: var(--app-danger);
}

.table-v3-menu .menu-item.delete:hover {
  background-color: var(--app-danger-soft);
}

.table-v3-menu .menu-item.disabled {
  opacity: 0.4;
  pointer-events: none;
  cursor: default;
}

.table-v3-menu .menu-separator {
  height: 1px;
  background-color: var(--app-border-soft);
  margin: 4px 0;
}

.table-v3-menu .icon {
  width: 16px;
  height: 16px;
  color: inherit;
}

.menu-item.has-submenu {
  position: relative;
}

.submenu {
  position: absolute;
  left: 100%;
  top: calc(-4px + var(--submenu-offset-y, 0px));
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-popover);
  border-radius: 6px;
  padding: 4px;
  min-width: 150px;
  z-index: 200;
}

.table-v3-menu.submenu-opens-left .submenu {
  left: auto;
  right: 100%;
}

.color-submenu {
  width: 160px;
}

.color-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  padding: 4px;
}

.color-option {
  width: 24px;
  height: 24px;
  border-radius: 4px;
  cursor: pointer;
  border: 1px solid var(--app-border-soft);
}

.color-option:hover {
  transform: scale(1.1);
  box-shadow: var(--app-shadow-card);
}
</style>
