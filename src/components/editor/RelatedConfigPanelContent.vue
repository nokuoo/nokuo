<template>
  <div class="related-config-content">
    <section class="panel-section">
      <div class="panel-section-head">
        <Link2 :size="14" />
        <span>{{ t('editor.relatedPanel.linkedProjects') }}</span>
        <span class="section-count">{{ linkedProjects.length }}</span>
      </div>
      <div v-if="linkedProjects.length > 0" class="related-project-list">
        <button
          v-for="entry in linkedProjects"
          :key="entry.linkId"
          class="related-project-item"
          type="button"
          @click="emit('open-project', entry.projectId)"
        >
          <span class="item-icon item-icon--project">
            <Link2 :size="14" />
          </span>
          <span class="item-copy">
            <strong>{{ entry.projectName }}</strong>
            <span>{{ entry.relationLabel }}</span>
          </span>
        </button>
      </div>
      <div v-else class="section-empty">{{ t('editor.relatedPanel.noLinkedProjects') }}</div>
    </section>

    <section class="panel-section">
      <div class="panel-section-head">
        <KeyRound :size="14" />
        <span>{{ t('editor.relatedPanel.linkedConfigs') }}</span>
        <span class="section-count">{{ entries.length }}</span>
      </div>
      <div v-if="entries.length > 0" class="related-config-list">
        <button
          v-for="entry in entries"
          :key="entry.item.id"
          class="related-config-item"
          type="button"
          @click="emit('open-config', entry.item)"
        >
          <span class="item-icon">
            <component :is="resolveIcon(entry.item.type)" :size="15" />
          </span>
          <span class="item-copy">
            <strong>{{ entry.item.name }}</strong>
            <span>{{ getConfigTypeLabel(entry.item.type) }} · {{ entry.projectName }}</span>
          </span>
        </button>
      </div>
      <div v-else class="section-empty">{{ t('editor.relatedPanel.noLinkedConfigs') }}</div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { Bot, Database, GitBranch, Globe, KeyRound, LayoutPanelTop, Link2, Puzzle, Server, UserRound } from 'lucide-vue-next'
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ConfigItem, ConfigType } from '@/stores/devWorkspace'
import { getConfigTypeLabel } from '@/components/features/dev-workspace/devWorkspaceSchema'

defineProps<{
  entries: Array<{
    item: ConfigItem
    projectName: string
    ownerLabel: string
  }>
  linkedProjects: Array<{
    linkId: string
    projectId: string
    projectName: string
    relationLabel: string
  }>
}>()

const emit = defineEmits<{
  (e: 'open-config', item: ConfigItem): void
  (e: 'open-project', projectId: string): void
}>()

const { t } = useI18n()

const icons: Record<ConfigType, Component> = {
  database: Database,
  server: Server,
  apikey: KeyRound,
  aiprovider: Bot,
  website: Globe,
  panel: LayoutPanelTop,
  account: UserRound,
  platform: Puzzle,
  devaccess: GitBranch,
}

function resolveIcon(type: ConfigType) {
  return icons[type] || Puzzle
}
</script>

<style scoped>
.related-config-content {
  display: contents;
}

.panel-section {
  display: grid;
  gap: 8px;
}

.panel-section-head {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 650;
}

.section-count {
  min-width: 16px;
  height: 16px;
  padding: 0 5px;
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-selected);
  color: var(--app-text-muted);
  font-size: var(--app-font-2xs);
  line-height: 16px;
  text-align: center;
}

.section-empty {
  padding: 6px 0 2px;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
}

.related-project-list,
.related-config-list {
  display: grid;
  gap: 6px;
}

.related-project-item,
.related-config-item {
  width: 100%;
  min-width: 0;
  display: grid;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  text-align: left;
}

.related-project-item {
  grid-template-columns: 24px minmax(0, 1fr);
}

.related-config-item {
  grid-template-columns: 26px minmax(0, 1fr);
}

.related-project-item:hover,
.related-config-item:hover {
  border-color: var(--app-border-soft);
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.item-icon {
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  background: var(--app-surface-subtle);
  color: inherit;
}

.item-icon--project {
  background: color-mix(in srgb, var(--app-accent) 8%, var(--app-surface-subtle));
  color: var(--app-accent);
}

.item-copy {
  min-width: 0;
  display: grid;
  gap: 2px;
}

.item-copy strong,
.item-copy span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-copy strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 650;
}

.item-copy span {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}
</style>
