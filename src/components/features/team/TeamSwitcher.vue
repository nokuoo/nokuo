<template>
  <div ref="switcherRef" class="team-switcher">
    <button
      type="button"
      class="team-switcher__trigger"
      :class="{ 'is-collapsed': props.collapsed, 'is-open': open }"
      :title="t('team.manageTeam')"
      @click="handleTriggerClick"
    >
      <UsersRound :size="15" />
      <span v-if="!props.collapsed" class="team-switcher__name">{{ currentTeamName }}</span>
      <ChevronRight v-if="!props.collapsed" :size="14" class="team-switcher__caret" />
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="panelRef"
        class="team-switcher__popover"
        :style="panelStyle"
      >
        <div class="team-switcher__search">
          <Search :size="14" />
          <input
            v-model="query"
            type="text"
            :placeholder="t('team.searchTeams')"
            @keydown.stop
          />
        </div>
        <div class="team-switcher__list">
          <button
            v-for="team in filteredTeams"
            :key="team.id"
            type="button"
            class="team-switcher__item"
            :class="{ active: team.id === currentTeamId }"
            @click="switchToTeam(team.id)"
          >
            <span class="team-switcher__avatar">{{ team.name.slice(0, 1) }}</span>
            <span class="team-switcher__item-name">{{ team.name }}</span>
            <span class="team-switcher__role">{{ t(`settings.team.roles.${team.role}`) }}</span>
            <Check v-if="team.id === currentTeamId" :size="14" class="team-switcher__check" />
          </button>
          <div v-if="filteredTeams.length === 0" class="team-switcher__empty">
            {{ t('settings.team.noTeams') }}
          </div>
        </div>
        <div class="team-switcher__footer">
          <button type="button" class="team-switcher__footer-item" @click="openEvent('nokuo-open-team-create')">
            <Plus :size="14" />{{ t('team.createTeam') }}
          </button>
          <button type="button" class="team-switcher__footer-item" @click="openEvent('nokuo-open-team-join')">
            <LogIn :size="14" />{{ t('team.joinTeam') }}
          </button>
          <button
            v-if="currentTeamId && canManage"
            type="button"
            class="team-switcher__footer-item"
            @click="openEvent('nokuo-open-team-members')"
          >
            <Settings2 :size="14" />{{ t('team.manageTeam') }}
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronRight, LogIn, Plus, Search, Settings2, UsersRound } from 'lucide-vue-next'
import { useAccountStore } from '@/stores/account'
import { useTeamsStore } from '@/stores/teams'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import { useEventListener } from '@/hooks/use-event-listener'

const props = withDefaults(defineProps<{ collapsed?: boolean }>(), { collapsed: false })

const { t } = useI18n()
const accountStore = useAccountStore()
const teamsStore = useTeamsStore()
const teamWorkspace = useTeamWorkspaceStore()

const open = ref(false)
const query = ref('')
const switcherRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const panelStyle = ref<Record<string, string>>({})

const currentTeamId = computed(() => teamWorkspace.context?.teamId ?? teamsStore.selectedTeamId)
const currentTeamName = computed(() => {
  const team = teamsStore.sharedTeams.find((item) => item.id === currentTeamId.value)
  return team?.name || t('team.selectTeamFirst')
})
const canManage = computed(() => {
  const team = teamsStore.sharedTeams.find((item) => item.id === currentTeamId.value)
  return team?.role === 'owner' || team?.role === 'admin'
})
const filteredTeams = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return teamsStore.sharedTeams
  return teamsStore.sharedTeams.filter((team) => team.name.toLowerCase().includes(keyword))
})

onMounted(() => {
  if (accountStore.isAuthenticated) void teamsStore.loadTeams()
})

useEventListener('mousedown', (event: Event) => {
  if (!open.value) return
  const target = event.target as Node | null
  if (!target) return
  if (switcherRef.value?.contains(target) || panelRef.value?.contains(target)) return
  open.value = false
}, document)
useEventListener('resize', updatePosition)
useEventListener('scroll', updatePosition, window, { capture: true })

function handleTriggerClick(event: MouseEvent) {
  triggerRef.value = event.currentTarget as HTMLElement
  open.value = !open.value
  if (open.value) void nextTick(updatePosition)
}

function updatePosition() {
  if (!open.value || !triggerRef.value) return
  const rect = triggerRef.value.getBoundingClientRect()
  const viewportPadding = 8
  const estimatedPanelHeight = 360
  const top = Math.min(
    Math.max(viewportPadding, rect.top),
    Math.max(viewportPadding, window.innerHeight - estimatedPanelHeight - viewportPadding),
  )
  panelStyle.value = {
    position: 'fixed',
    top: `${top}px`,
    left: `${rect.right - 80}px`,
  }
}

async function switchToTeam(teamId: string) {
  open.value = false
  await teamsStore.selectTeam(teamId)
  await teamWorkspace.switchTeam(teamId)
}

function openEvent(name: string) {
  open.value = false
  window.dispatchEvent(new CustomEvent(name))
}
</script>

<style scoped>
.team-switcher { position: relative; }

.team-switcher__trigger {
  width: 100%;
  min-height: 34px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 76%, transparent);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 94%, var(--app-surface-muted));
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  text-align: left;
}

.team-switcher__trigger.is-collapsed { justify-content: center; padding-left: 0; padding-right: 0; }
.team-switcher__trigger:hover, .team-switcher__trigger.is-open { color: var(--app-text-primary); border-color: var(--workspace-accent-line); }
.team-switcher__name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.team-switcher__caret { flex: 0 0 auto; color: var(--app-text-muted); }

.team-switcher__popover {
  z-index: 60;
  width: 280px;
  max-width: calc(100vw - 16px);
  padding: 8px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-popover, 0 12px 32px rgba(15, 23, 42, 0.16));
}

.team-switcher__search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 8px;
  height: 32px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  color: var(--app-text-muted);
}

.team-switcher__search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--app-text-primary);
  font: inherit;
  font-size: var(--app-font-sm);
}

.team-switcher__list { display: grid; gap: 2px; margin-top: 8px; max-height: 240px; overflow-y: auto; }

.team-switcher__item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  text-align: left;
}

.team-switcher__item:hover { background: var(--app-surface-hover); }
.team-switcher__item.active { background: var(--workspace-accent-soft); color: var(--workspace-accent-ink); }

.team-switcher__avatar {
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-sm);
  background: var(--workspace-accent-soft);
  color: var(--workspace-accent-ink);
  font-size: var(--app-font-xs);
  font-weight: 700;
}

.team-switcher__item-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.team-switcher__role { color: var(--app-text-muted); font-size: var(--app-font-xs); }
.team-switcher__check { color: var(--workspace-accent-ink); flex: 0 0 auto; }
.team-switcher__empty { padding: 10px 8px; color: var(--app-text-muted); font-size: var(--app-font-sm); }

.team-switcher__footer {
  display: grid;
  gap: 2px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--app-border-soft);
}

.team-switcher__footer-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  text-align: left;
}

.team-switcher__footer-item:hover { background: var(--app-surface-hover); color: var(--app-text-primary); }
</style>
