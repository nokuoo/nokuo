<template>
  <section class="team-dashboard">
    <div class="team-dashboard__card">
      <span class="team-dashboard__label">{{ t('team.dashboardConfigs') }}</span>
      <strong class="team-dashboard__value">{{ stats.totalConfigs }}</strong>
    </div>
    <div class="team-dashboard__card">
      <span class="team-dashboard__label">{{ t('team.dashboardProjects') }}</span>
      <strong class="team-dashboard__value">{{ stats.totalProjects }}</strong>
    </div>
    <div class="team-dashboard__card">
      <span class="team-dashboard__label">{{ t('team.dashboardMembers') }}</span>
      <strong class="team-dashboard__value">{{ memberCount }}</strong>
    </div>
    <div class="team-dashboard__card" :class="{ warning: stats.expiringSoon > 0 }">
      <span class="team-dashboard__label">{{ t('team.dashboardExpiring') }}</span>
      <strong class="team-dashboard__value">{{ stats.expiringSoon }}</strong>
    </div>
    <div class="team-dashboard__card" :class="{ warning: stats.rotationDue > 0 }">
      <span class="team-dashboard__label">{{ t('team.dashboardRotationDue') }}</span>
      <strong class="team-dashboard__value">{{ stats.rotationDue }}</strong>
    </div>
    <button
      v-if="canManage && pendingApprovals > 0"
      type="button"
      class="team-dashboard__card team-dashboard__card--button"
      @click="emit('open-members')"
    >
      <span class="team-dashboard__label">{{ t('team.dashboardPendingApprovals') }}</span>
      <strong class="team-dashboard__value">{{ pendingApprovals }}</strong>
      <span class="team-dashboard__hint">{{ t('team.viewMembers') }}</span>
    </button>
    <div v-if="stats.recentItems.length > 0" class="team-dashboard__recent">
      <span class="team-dashboard__label">{{ t('team.dashboardRecent') }}</span>
      <button
        v-for="item in stats.recentItems.slice(0, 4)"
        :key="item.id"
        type="button"
        class="team-dashboard__recent-item"
        @click="emit('open-item', item)"
      >
        {{ item.name }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ConfigItem } from '@/stores/devWorkspace'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'

defineProps<{
  memberCount: number
  pendingApprovals: number
}>()

const emit = defineEmits<{
  (e: 'open-members'): void
  (e: 'open-item', item: ConfigItem): void
}>()

const { t } = useI18n()
const teamWorkspace = useTeamWorkspaceStore()
const stats = computed(() => teamWorkspace.stats)
const canManage = computed(() => teamWorkspace.canManage)
</script>

<style scoped>
.team-dashboard {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: var(--app-space-2);
  margin-bottom: var(--app-space-3);
}

.team-dashboard__card {
  display: grid;
  gap: 4px;
  padding: var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
  text-align: left;
  font: inherit;
}

.team-dashboard__card--button { cursor: pointer; }
.team-dashboard__card--button:hover { border-color: var(--workspace-accent-line); }
.team-dashboard__card.warning { border-color: var(--app-warning-border, var(--app-border)); }

.team-dashboard__label { color: var(--app-text-muted); font-size: var(--app-font-xs); font-weight: 600; }
.team-dashboard__value { color: var(--app-text-primary); font-size: var(--app-font-xl); line-height: 1.2; }
.team-dashboard__hint { color: var(--workspace-accent-ink); font-size: var(--app-font-xs); font-weight: 600; }

.team-dashboard__recent {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--app-space-1) var(--app-space-2);
  grid-column: 1 / -1;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
}

.team-dashboard__recent-item {
  padding: 2px 8px;
  border: 1px solid transparent;
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: var(--app-font-xs);
  cursor: pointer;
}
.team-dashboard__recent-item:hover {
  border-color: var(--workspace-accent-line);
  color: var(--workspace-accent-ink);
}
</style>
