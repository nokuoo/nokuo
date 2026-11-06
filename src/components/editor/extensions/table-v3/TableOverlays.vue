<template>
    <Teleport to="body">
        <div v-if="hoverState.tablePos !== null || showSelectionOverlay || menuState.visible" class="table-v3-overlay">
            <!-- Selection Overlay -->
            <div v-if="showSelectionOverlay && selectionRect" class="table-v3-selection-overlay"
                :style="selectionOverlayStyle">
                <div class="selection-handle" :class="{ active: menuState.visible && menuState.type === 'selection' }"
                    @click.stop="handleSelectionHandleClick" @mousedown.stop>
                    <Grid2X2 :size="10" color="white" />
                </div>
            </div>

            <!-- Row Handle -->
            <div class="table-v3-handle row-handle" :class="{ 'active': isRowActive }" :style="rowHandleStyle"
                @mousedown.prevent @click.stop="handleRowClick($event)" @contextmenu.prevent.stop="handleRowContextMenu">
                <GripVertical class="handle-icon" :size="14" />
            </div>

            <!-- Column Handle -->
            <div class="table-v3-handle col-handle" :class="{ 'active': isColActive }" :style="colHandleStyle"
                @mousedown.prevent @click.stop="handleColClick($event)" @contextmenu.prevent.stop="handleColContextMenu">
                <GripHorizontal class="handle-icon" :size="14" />
            </div>

            <!-- Add Column Button (Right Handle) -->
            <div class="table-v3-handle add-button" :style="addColBarStyle" @mousedown.prevent @click.stop="addColumn">
                <Plus :size="14" />
            </div>

            <!-- Add Row Button (Bottom Handle) -->
            <div class="table-v3-handle add-button" :style="addRowBarStyle" @mousedown.prevent @click.stop="addRow">
                <Plus :size="14" />
            </div>

            <!-- Context Menu -->
            <TableContextMenu
                :visible="menuState.visible"
                :menu-type="menuState.type"
                :menu-style="menuStyle"
                :submenu-opens-left="submenuOpensLeft"
                :submenu-state="submenuState"
                :is-action-disabled="isActionDisabled"
                v-model:menu-size="menuSize"
                @action="handleDescriptorAction"
                @palette-action="handlePaletteAction"
                @open-submenu="openSubmenu"
                @close-submenu="scheduleCloseSubmenu"
                @cancel-close-submenu="cancelSubmenuClose"
            />
        </div>
    </Teleport>
</template>

<script setup lang="ts">
import { type PropType } from 'vue'
import { Editor } from '@tiptap/vue-3'
import { GripVertical, GripHorizontal, Plus, Grid2X2 } from 'lucide-vue-next'
import { useTableOverlayState } from './composables/useTableOverlayState'
import TableContextMenu from './ui/TableContextMenu.vue'

const props = defineProps({
    editor: {
        type: Object as PropType<Editor>,
        required: true,
    },
})

// Destructure so Vue template type-checker can auto-unwrap refs/computeds
const {
    hoverState,
    selectionRect,
    showSelectionOverlay,
    selectionOverlayStyle,
    isRowActive,
    isColActive,
    rowHandleStyle,
    colHandleStyle,
    addColBarStyle,
    addRowBarStyle,
    menuState,
    menuSize,
    menuStyle,
    submenuOpensLeft,
    submenuState,
    handleRowClick,
    handleColClick,
    handleRowContextMenu,
    handleColContextMenu,
    handleSelectionHandleClick,
    handleDescriptorAction,
    handlePaletteAction,
    isActionDisabled,
    openSubmenu,
    cancelSubmenuClose,
    scheduleCloseSubmenu,
    closeMenu,
    addColumn,
    addRow,
} = useTableOverlayState(props)
</script>

<style scoped>
.table-v3-overlay {
    pointer-events: none;
    z-index: 9998;
}

.table-v3-overlay>* {
    pointer-events: auto;
}

/* Handle Styles */
.table-v3-handle {
    background-color: var(--app-surface-subtle);
    border-radius: 6px;
    color: var(--app-text-muted);
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    justify-content: center;
}

.table-v3-handle:hover,
.table-v3-handle.active {
    background-color: var(--app-accent) !important;
    color: var(--app-text-inverse) !important;
    z-index: 10000;
}

/* Add Button Styles */
.add-button {
    background-color: var(--app-surface-subtle);
    border-radius: 6px;
    color: var(--app-text-muted);
    transition: background-color 0.2s;
}

.add-button:hover {
    background-color: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.table-v3-selection-overlay {
    /* Positioning handled via inline style from composable */
}

.selection-handle {
    position: absolute;
    width: 16px;
    height: 16px;
    background-color: var(--app-accent);
    border: 1px solid var(--app-surface);
    border-radius: 4px;
    top: 50%;
    right: -8px;
    transform: translateY(-50%);
    cursor: pointer;
    z-index: 101;
    pointer-events: auto;
    box-shadow: var(--app-shadow-card);
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    justify-content: center;
}

.selection-handle::after {
    content: '';
    position: absolute;
    top: -8px;
    left: -8px;
    right: -8px;
    bottom: -8px;
}

.selection-handle:hover,
.selection-handle.active {
    transform: translateY(-50%) scale(1.1);
    box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.handle-icon {
    width: 16px;
    height: 16px;
    color: inherit;
}
</style>
