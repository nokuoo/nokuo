<template>
  <aside class="project-detail-panel">
    <AppEmptyState
      v-if="!project"
      :description="emptyDescription"
      class="project-detail-empty"
    />

    <template v-else>
      <header class="project-detail-header">
        <span class="project-detail-eyebrow">{{ ownerLabel }}</span>
        <h2>{{ project.name }}</h2>
        <p>{{ project.description || descriptionPlaceholder }}</p>
      </header>

      <section class="project-detail-metrics">
        <article>
          <span>{{ statsLabels.configs }}</span>
          <strong>{{ configCount }}</strong>
        </article>
        <article>
          <span>{{ statsLabels.relatedDocs }}</span>
          <strong>{{ relatedDocCount }}</strong>
        </article>
        <article>
          <span>{{ statsLabels.secrets }}</span>
          <strong>{{ secretItemCount }}</strong>
        </article>
        <article>
          <span>{{ statsLabels.projectType }}</span>
          <strong class="metric-text">{{ projectTypeLabel }}</strong>
        </article>
      </section>

      <section class="project-detail-section">
        <header class="project-detail-section__head">
          <h3>{{ panelLabels.quickActions }}</h3>
          <button type="button" @click="$emit('open-config-overview')">
            {{ actionLabels.configOverview }}
          </button>
        </header>
        <div class="project-module-actions">
          <button
            v-for="module in moduleStats"
            :key="module.type"
            type="button"
            class="project-module-chip"
            @click="$emit('open-module', module.type)"
          >
            <span>{{ module.label }}</span>
            <strong>{{ module.count }}</strong>
          </button>
          <button v-if="moduleStats.length === 0" type="button" class="project-module-chip" @click="$emit('open-config-overview')">
            <span>{{ emptyLabels.projectNoConfigs }}</span>
          </button>
        </div>
      </section>

      <section class="project-detail-section">
        <header class="project-detail-section__head">
          <h3>{{ panelLabels.relatedDocs }}</h3>
          <button type="button" @click="$emit('open-knowledge-center')">
            {{ actionLabels.knowledgeCenter }}
          </button>
        </header>
        <ul v-if="relatedDocs.length" class="project-doc-list">
          <li v-for="entry in relatedDocs" :key="entry.link.id">
            <button type="button" class="project-doc-row" @click="$emit('open-document', entry.file)">
              <span>
                <strong>{{ entry.file.name }}</strong>
                <small>{{ relationLabels[entry.link.relationType] || relationLabels.projectLinked }}</small>
              </span>
            </button>
            <button
              type="button"
              class="project-doc-unlink"
              :title="actionLabels.unlink"
              @click="$emit('unlink-doc', entry.link.id)"
            >
              <X :size="12" />
            </button>
          </li>
        </ul>
        <p v-else class="project-detail-empty-line">{{ emptyLabels.noRelatedDocs }}</p>
      </section>

      <section class="project-detail-section">
        <header class="project-detail-section__head">
          <h3>{{ panelLabels.manage }}</h3>
        </header>
        <div class="project-manage-actions">
          <button type="button" @click="$emit('edit-project', project)">
            <Pencil :size="14" />
            {{ commonLabels.edit }}
          </button>
          <button type="button" @click="$emit('toggle-archive', project)">
            <Archive :size="14" />
            {{ project.archived ? actionLabels.restore : actionLabels.archive }}
          </button>
          <button type="button" class="danger" @click="$emit('delete-project', project)">
            <Trash2 :size="14" />
            {{ actionLabels.delete }}
          </button>
        </div>
      </section>
    </template>
  </aside>
</template>

<script setup lang="ts">
import { Archive, Pencil, Trash2, X } from 'lucide-vue-next'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import type { FileNode } from '@/stores/files'
import type { ConfigType, Project, ProjectDocumentRelationType } from '@/stores/devWorkspace'

type ModuleStat = {
  type: ConfigType
  label: string
  count: number
}

type RelatedDocEntry = {
  link: {
    id: string
    relationType: ProjectDocumentRelationType
  }
  file: FileNode
}

const props = defineProps<{
  project: Project | null
  emptyDescription: string
  descriptionPlaceholder: string
  ownerLabel: string
  projectTypeLabel: string
  configCount: number
  relatedDocCount: number
  secretItemCount: number
  moduleStats: ModuleStat[]
  relatedDocs: RelatedDocEntry[]
  statsLabels: {
    configs: string
    relatedDocs: string
    secrets: string
    projectType: string
  }
  panelLabels: {
    quickActions: string
    relatedDocs: string
    manage: string
  }
  actionLabels: {
    configOverview: string
    knowledgeCenter: string
    unlink: string
    archive: string
    restore: string
    delete: string
  }
  emptyLabels: {
    projectNoConfigs: string
    noRelatedDocs: string
  }
  relationLabels: Record<ProjectDocumentRelationType, string> & { projectLinked: string }
  commonLabels: {
    edit: string
  }
}>()

defineEmits<{
  (e: 'open-config-overview'): void
  (e: 'open-module', module: ConfigType): void
  (e: 'open-knowledge-center'): void
  (e: 'open-document', file: FileNode): void
  (e: 'unlink-doc', linkId: string): void
  (e: 'edit-project', project: Project): void
  (e: 'toggle-archive', project: Project): void
  (e: 'delete-project', project: Project): void
}>()
</script>

<style scoped>
.project-detail-panel {
  position: sticky;
  top: 14px;
  display: grid;
  gap: var(--app-space-3);
  min-width: 0;
  padding: var(--app-space-3);
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 76%, transparent);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 92%, var(--app-surface-muted));
}

.project-detail-empty {
  min-height: 220px;
}

.project-detail-header {
  display: grid;
  gap: var(--app-space-1);
}

.project-detail-eyebrow {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 700;
}

.project-detail-header h2 {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-xl);
  line-height: 1.25;
}

.project-detail-header p {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  line-height: 1.55;
}

.project-detail-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--app-space-2);
}

.project-detail-metrics article {
  display: grid;
  gap: var(--app-space-1);
  padding: var(--app-space-2);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.project-detail-metrics span {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 700;
}

.project-detail-metrics strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-xl);
  line-height: 1;
}

.project-detail-metrics .metric-text {
  align-self: end;
  overflow: hidden;
  font-size: var(--app-font-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-detail-section {
  display: grid;
  gap: var(--app-space-2);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border-soft);
}

.project-detail-section__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
}

.project-detail-section__head h3 {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
}

.project-detail-section__head button {
  border: 0;
  background: transparent;
  color: var(--app-accent);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  font-weight: 700;
}

.project-module-actions,
.project-manage-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}

.project-module-chip,
.project-manage-actions button {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  min-height: 32px;
  padding: 0 var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  font-weight: 700;
}

.project-module-chip:hover,
.project-manage-actions button:hover {
  border-color: var(--app-border);
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.project-module-chip strong {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-muted);
  color: var(--app-text-primary);
  font-size: var(--app-font-xs);
}

.project-doc-list {
  display: grid;
  gap: var(--app-space-15);
  margin: 0;
  padding: 0;
  list-style: none;
}

.project-doc-list li {
  display: flex;
  align-items: center;
  gap: var(--app-space-1);
}

.project-doc-row {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--app-space-2) 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
}

.project-doc-row span {
  min-width: 0;
  display: grid;
  gap: 3px;
}

.project-doc-row strong {
  overflow: hidden;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-doc-row small {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.project-doc-unlink {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
}

.project-doc-unlink:hover,
.project-manage-actions button.danger:hover {
  border-color: color-mix(in srgb, var(--app-danger) 36%, var(--app-border-soft));
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.project-detail-empty-line {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.6;
}
</style>
