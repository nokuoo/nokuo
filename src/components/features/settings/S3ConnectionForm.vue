<template>
  <div class="settings-row is-block advanced-storage-row">
    <div class="settings-row-copy">
      <strong>{{ $t('settings.storageSummary.stepConnection') }}</strong>
      <span>{{ $t('settings.storageSummary.providerPresetHelp') }}</span>
    </div>
    <div class="storage-setup-stack">
      <FormField :label="$t('restoreVault.providerLabel')" orientation="vertical">
        <div class="provider-select-row">
          <AppSelect v-model="providerValue" :options="providerOptions" />
          <span
            class="provider-hint-icon"
            :data-tooltip="$t(providerMeta.hintKey)"
          >
            <Info :size="14" />
          </span>
        </div>
        <button type="button" class="provider-doc-link" @click="emit('open-docs')">
          <ExternalLink :size="13" />
          <span>{{ $t('settings.storageSummary.providerDocsLabel') }}</span>
          <code>{{ providerMeta.docsUrl }}</code>
        </button>
      </FormField>

      <div class="form-grid">
        <FormField :label="$t('settings.s3.accessKey')" required orientation="vertical">
          <Input v-model="draft.accessKeyId" autocomplete="off" />
        </FormField>

        <FormField :label="$t('settings.s3.secretKey')" required orientation="vertical">
          <Input v-model="draft.secretAccessKey" type="password" :show-password="true" autocomplete="off" />
        </FormField>
      </div>

      <div v-if="showEndpointInCore || showRegionInCore" class="form-grid">
        <FormField v-if="showRegionInCore" :label="$t('settings.s3.region')" required orientation="vertical">
          <AppSelect v-if="regionOptions.length" v-model="draft.region" :options="regionOptions" />
          <Input v-else v-model="draft.region" placeholder="auto" />
        </FormField>

        <FormField v-if="showEndpointInCore" :label="$t('settings.s3.endpoint')" required orientation="vertical">
          <Input v-model="draft.endpoint" :placeholder="endpointPlaceholder" />
        </FormField>
      </div>

      <FormField :label="$t('settings.s3.bucket')" required orientation="vertical">
        <div class="bucket-discovery-row">
          <AppSelect v-if="bucketOptions.length" v-model="draft.bucket" :options="bucketOptions" />
          <Input v-else v-model="draft.bucket" autocomplete="off" />
          <AppButton
            variant="secondary"
            size="sm"
            :disabled="isDiscoveringBuckets || !canDiscoverBuckets"
            @click="emit('discover-buckets')"
          >
            {{ isDiscoveringBuckets ? $t('restoreVault.discoveringBuckets') : $t('restoreVault.discoverBuckets') }}
          </AppButton>
        </div>
        <span v-if="bucketDiscoveryMsg" class="field-hint-text">{{ bucketDiscoveryMsg }}</span>
      </FormField>

      <div class="advanced-storage-block">
        <button type="button" class="advanced-toggle" @click="showAdvanced = !showAdvanced">
          <ChevronDown :size="15" :class="{ open: showAdvanced }" />
          {{ showAdvanced ? $t('settings.storageSummary.hideAdvanced') : $t('settings.storageSummary.showAdvanced') }}
        </button>
        <span class="field-hint-text">{{ $t('settings.storageSummary.advancedHelp') }}</span>
      </div>

      <div v-if="showAdvanced" class="form-grid">
        <FormField v-if="!showRegionInCore" :label="$t('settings.s3.region')" required orientation="vertical">
          <AppSelect v-if="regionOptions.length" v-model="draft.region" :options="regionOptions" />
          <Input v-else v-model="draft.region" placeholder="auto" />
        </FormField>

        <FormField v-if="!showEndpointInCore" :label="$t('settings.s3.endpoint')" required orientation="vertical">
          <Input v-model="draft.endpoint" :placeholder="endpointPlaceholder" />
        </FormField>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, ExternalLink, Info } from 'lucide-vue-next'
import FormField from '@/components/ui/form/FormField.vue'
import { Input } from '@/components/ui/input'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import type { S3Config } from '../../../stores/settings'
import type { StorageProviderId, StorageProviderOption } from '@/hooks/use-s3-provider-config'

const props = defineProps<{
  draft: S3Config
  selectedProvider: StorageProviderId
  providerMeta: StorageProviderOption
  providerOptions: AppSelectOption[]
  regionOptions: AppSelectOption[]
  bucketOptions: AppSelectOption[]
  endpointPlaceholder: string
  bucketDiscoveryMsg: string
  isDiscoveringBuckets: boolean
  canDiscoverBuckets: boolean
  showEndpointInCore: boolean
  showRegionInCore: boolean
}>()

const emit = defineEmits<{
  'update:selectedProvider': [value: StorageProviderId]
  'discover-buckets': []
  'open-docs': []
}>()

const showAdvanced = ref(false)

const providerValue = computed({
  get: () => props.selectedProvider,
  set: (value: string | number) => emit('update:selectedProvider', value as StorageProviderId),
})
</script>

<style scoped>
.workflow-row.is-block {
  align-items: start;
  grid-template-columns: 28px minmax(0, 1fr);
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--app-space-3);
}
.storage-setup-stack {
  display: grid;
  gap: var(--app-space-3);
}
.advanced-storage-row {
  padding-top: var(--app-space-3);
}
.advanced-toggle {
  width: fit-content;
  min-height: var(--app-control-sm);
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  padding: 0 var(--app-space-3);
  font-size: var(--app-font-sm);
  font-weight: 600;
  cursor: pointer;
}
.advanced-toggle:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface-hover);
}
.advanced-toggle svg {
  transition: transform var(--app-motion-base);
}
.advanced-toggle svg.open {
  transform: rotate(180deg);
}
.bucket-discovery-row {
  display: flex;
  align-items: stretch;
  gap: var(--app-space-2);
}
.bucket-discovery-row > :first-child {
  flex: 1;
  min-width: 0;
}
.field-hint-text {
  display: block;
  margin-top: 4px;
  font-size: var(--app-font-xs);
  line-height: 1.4;
  color: var(--app-text-muted);
}
.provider-select-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-15);
}
.provider-select-row > :first-child {
  flex: 1;
  min-width: 0;
}
.provider-doc-link {
  width: 100%;
  min-height: 28px;
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  margin-top: 6px;
  border: 0;
  background: transparent;
  color: var(--app-text-muted);
  padding: 0;
  font-size: var(--app-font-xs);
  line-height: 1.4;
  cursor: pointer;
  text-align: left;
}
.provider-doc-link:hover {
  color: var(--app-text-secondary);
}
.provider-doc-link > svg,
.provider-doc-link > span {
  flex-shrink: 0;
}
.provider-doc-link > span {
  font-weight: 650;
}
.provider-doc-link > code {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: inherit;
  font-family: var(--app-font-mono);
  font-size: var(--app-font-xs);
}
.provider-hint-icon {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  color: var(--app-text-muted);
  cursor: help;
}
.provider-hint-icon::after {
  content: attr(data-tooltip);
  position: absolute;
  top: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
  white-space: nowrap;
  background: var(--app-text-primary);
  color: var(--app-text-inverse);
  padding: 5px 10px;
  border-radius: var(--app-radius-sm);
  font-size: var(--app-font-sm);
  font-weight: 500;
  line-height: 1.4;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--app-motion-fast);
}
.provider-hint-icon:hover::after {
  opacity: 1;
}
.settings-row,
.settings-action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);
  min-width: 0;
  padding: 11px 0;
  border-top: 1px solid var(--app-border-soft);
}
.settings-row.is-block {
  display: grid;
  align-items: start;
  justify-content: stretch;
  gap: 10px;
}
.settings-row-copy {
  min-width: 0;
  display: grid;
  gap: var(--app-space-1);
}
.settings-row-copy strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 650;
  line-height: 1.35;
}
.settings-row-copy span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}
@keyframes rotate {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}
@media (max-width: 900px) {
.summary-strip,
  .section-head.inline,
  .action-bar,
  .empty-action,
  .settings-row,
  .settings-action-row {
    align-items: stretch;
    flex-direction: column;
  }
.form-grid {
    grid-template-columns: 1fr;
  }
.bucket-discovery-row {
    flex-direction: column;
  }
}
</style>
