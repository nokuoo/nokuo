import { computed, reactive, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSettingsStore, type S3Config } from '@/stores/settings'
import { useTelemetryStore } from '@/stores/telemetry'
import { describeSuspectFields } from '@/utils/s3-diagnostics'
import { notificationService } from '@/services/notification-service'
import type { AppSelectOption } from '@/components/ui/select/AppSelect.vue'

// ── Types ──────────────────────────────────────────────────────────────────────

export type StorageProviderId =
  | 'aliyun'
  | 'aws'
  | 'tencent'
  | 'qiniu'
  | 'volcengine'
  | 'cloudflare'
  | 'custom'

export interface StorageProviderOption {
  id: StorageProviderId
  labelKey: string
  hintKey: string
  docsUrl: string
  defaultRegion: string
  regions: string[]
}

export interface DiscoveredBucketOption {
  name: string
  region?: string
  endpoint?: string
}

export interface UseS3ProviderConfigOptions {
  /**
   * When true (default), switching provider resets
   * accessKeyId / secretAccessKey / endpoint / region / bucket.
   * Set to false for the Settings page where the user expects
   * existing credentials to be preserved.
   */
  resetOnProviderChange?: boolean
}

// ── Static data ────────────────────────────────────────────────────────────────

export const STORAGE_PROVIDER_OPTIONS: StorageProviderOption[] = [
  {
    id: 'aliyun',
    labelKey: 'restoreVault.providers.aliyun',
    hintKey: 'restoreVault.providerHints.aliyun',
    docsUrl: 'https://help.aliyun.com/zh/oss/developer-reference/use-aws-sdks-to-access-oss',
    defaultRegion: 'cn-beijing',
    regions: [
      'cn-beijing', 'cn-hangzhou', 'cn-shanghai', 'cn-shenzhen',
      'cn-guangzhou', 'cn-chengdu', 'cn-hongkong', 'ap-southeast-1', 'us-west-1',
    ],
  },
  {
    id: 'aws',
    labelKey: 'restoreVault.providers.aws',
    hintKey: 'restoreVault.providerHints.aws',
    docsUrl: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/GetStartedWithS3.html',
    defaultRegion: 'us-east-1',
    regions: [
      'us-east-1', 'us-west-2', 'us-west-1', 'eu-west-1',
      'eu-central-1', 'ap-northeast-1', 'ap-southeast-1', 'ap-southeast-2',
    ],
  },
  {
    id: 'tencent',
    labelKey: 'restoreVault.providers.tencent',
    hintKey: 'restoreVault.providerHints.tencent',
    docsUrl: 'https://cloud.tencent.com/document/product/436/41284',
    defaultRegion: 'ap-guangzhou',
    regions: [
      'ap-guangzhou', 'ap-shanghai', 'ap-beijing', 'ap-chengdu',
      'ap-hongkong', 'ap-singapore', 'na-siliconvalley',
    ],
  },
  {
    id: 'qiniu',
    labelKey: 'restoreVault.providers.qiniu',
    hintKey: 'restoreVault.providerHints.qiniu',
    docsUrl: 'https://developer.qiniu.com/kodo/4086/aws-s3-compatible',
    defaultRegion: 'cn-east-1',
    regions: [
      'cn-east-1', 'cn-east-2', 'cn-north-1',
      'cn-south-1', 'us-north-1', 'ap-southeast-1',
    ],
  },
  {
    id: 'volcengine',
    labelKey: 'restoreVault.providers.volcengine',
    hintKey: 'restoreVault.providerHints.volcengine',
    docsUrl: 'https://www.volcengine.com/docs/6349/111935',
    defaultRegion: 'cn-beijing',
    regions: ['cn-beijing', 'cn-shanghai', 'cn-guangzhou', 'ap-southeast-1'],
  },
  {
    id: 'cloudflare',
    labelKey: 'restoreVault.providers.cloudflare',
    hintKey: 'restoreVault.providerHints.cloudflare',
    docsUrl: 'https://developers.cloudflare.com/r2/get-started/s3/',
    defaultRegion: 'auto',
    regions: [],
  },
  {
    id: 'custom',
    labelKey: 'restoreVault.providers.custom',
    hintKey: 'restoreVault.providerHints.custom',
    docsUrl: 'https://docs.min.io/aistor/developers/s3-api-compatibility/',
    defaultRegion: 'auto',
    regions: [],
  },
]

// ── Pure helpers (exported for reuse / testing) ────────────────────────────────

export function buildProviderEndpoint(provider: StorageProviderId, region: string): string {
  const cleanRegion = region.trim()
  if (!cleanRegion || cleanRegion === 'auto') return ''

  if (provider === 'aws') {
    return cleanRegion === 'us-east-1'
      ? 'https://s3.amazonaws.com'
      : `https://s3.${cleanRegion}.amazonaws.com`
  }
  if (provider === 'aliyun') return `https://oss-${cleanRegion}.aliyuncs.com`
  if (provider === 'tencent') return `https://cos.${cleanRegion}.myqcloud.com`
  if (provider === 'qiniu') return `https://s3-${cleanRegion}.qiniucs.com`
  if (provider === 'volcengine') return `https://tos-s3-${cleanRegion}.volces.com`
  return ''
}

export function inferEndpointRegion(endpoint: string): string {
  const value = endpoint.trim()
  return (
    value.match(/(?:^|[./])oss-([a-z0-9-]+)\.aliyuncs\.com/i)?.[1] ||
    value.match(/s3[.-]([a-z0-9-]+)\.amazonaws\.com/i)?.[1] ||
    value.match(/cos\.([a-z0-9-]+)\.myqcloud\.com/i)?.[1] ||
    value.match(/s3-([a-z0-9-]+)\.qiniucs\.com/i)?.[1] ||
    value.match(/tos-s3-([a-z0-9-]+)\.volces\.com/i)?.[1] ||
    (value.match(/\.r2\.cloudflarestorage\.com/i) ? 'auto' : '') ||
    ''
  )
}

// ── Composable ─────────────────────────────────────────────────────────────────

export function useS3ProviderConfig(options: UseS3ProviderConfigOptions = {}) {
  const { resetOnProviderChange = true } = options

  const { t } = useI18n()
  const settingsStore = useSettingsStore()
  const telemetryStore = useTelemetryStore()

  // ── State ──────────────────────────────────────────────────────────────────

  const s3Draft = reactive<S3Config>(settingsStore.getS3ConfigSnapshot())
  const selectedProvider = ref<StorageProviderId>('aliyun')
  const discoveredBuckets = ref<DiscoveredBucketOption[]>([])
  const bucketDiscoveryMsg = ref('')
  const isDiscoveringBuckets = ref(false)
  const lastAutoRegion = ref('')
  const lastAutoEndpoint = ref('')

  // ── Computed ───────────────────────────────────────────────────────────────

  const selectedProviderMeta = computed(
    () =>
      STORAGE_PROVIDER_OPTIONS.find((p) => p.id === selectedProvider.value) ||
      STORAGE_PROVIDER_OPTIONS[0],
  )

  const regionSelectOptions = computed<AppSelectOption[]>(() =>
    selectedProviderMeta.value.regions.map((r) => ({ label: r, value: r })),
  )

  const providerSelectOptions = computed<AppSelectOption[]>(() =>
    STORAGE_PROVIDER_OPTIONS.map((p) => ({
      label: t(p.labelKey),
      value: p.id,
    })),
  )

  const bucketSelectOptions = computed<AppSelectOption[]>(() =>
    discoveredBuckets.value.map((b) => ({
      label: b.region ? `${b.name} · ${b.region}` : b.name,
      value: b.name,
    })),
  )

  const endpointPlaceholder = computed(() => {
    if (selectedProvider.value === 'cloudflare') {
      return 'https://<ACCOUNT_ID>.r2.cloudflarestorage.com'
    }
    return (
      buildProviderEndpoint(
        selectedProvider.value,
        s3Draft.region || selectedProviderMeta.value.defaultRegion,
      ) || 'https://s3.example.com'
    )
  })

  const canDiscoverBuckets = computed(
    () =>
      !!s3Draft.accessKeyId.trim() &&
      !!s3Draft.secretAccessKey.trim() &&
      (!['custom', 'cloudflare'].includes(selectedProvider.value) ||
        !!s3Draft.endpoint.trim()),
  )

  // ── Internal helpers ───────────────────────────────────────────────────────

  function applySuggestedEndpoint(force: boolean) {
    const endpoint = buildProviderEndpoint(
      selectedProvider.value,
      s3Draft.region || selectedProviderMeta.value.defaultRegion,
    )
    if (!endpoint) return

    const current = s3Draft.endpoint.trim()
    if (force || !current || current === lastAutoEndpoint.value) {
      s3Draft.endpoint = endpoint
      lastAutoEndpoint.value = endpoint
    }
  }

  function applyDiscoveredBucket(bucket: DiscoveredBucketOption) {
    s3Draft.bucket = bucket.name
    if (bucket.region) {
      s3Draft.region = bucket.region
      lastAutoRegion.value = bucket.region
    }
    if (bucket.endpoint) {
      s3Draft.endpoint = bucket.endpoint
      lastAutoEndpoint.value = bucket.endpoint
    }
  }

  // ── Watchers ───────────────────────────────────────────────────────────────

  // Infer region from endpoint changes
  watch(
    () => s3Draft.endpoint,
    (endpoint, prevEndpoint) => {
      const inferred = inferEndpointRegion(endpoint)
      if (!inferred) return

      const current = s3Draft.region.trim()
      const prevInferred = inferEndpointRegion(prevEndpoint || '')
      if (!current || current === lastAutoRegion.value || current === prevInferred) {
        s3Draft.region = inferred
        lastAutoRegion.value = inferred
      }
    },
  )

  // Provider change → reset + auto-fill
  watch(selectedProvider, () => {
    const previousAutoEndpoint = lastAutoEndpoint.value
    if (resetOnProviderChange) {
      s3Draft.accessKeyId = ''
      s3Draft.secretAccessKey = ''
      s3Draft.endpoint = ''
      s3Draft.region = ''
      s3Draft.bucket = ''
      discoveredBuckets.value = []
      bucketDiscoveryMsg.value = ''
      lastAutoRegion.value = ''
      lastAutoEndpoint.value = ''
    }

    const provider = selectedProviderMeta.value
    if (provider.defaultRegion && provider.defaultRegion !== 'auto') {
      s3Draft.region = provider.defaultRegion
      lastAutoRegion.value = provider.defaultRegion
    } else if (selectedProvider.value === 'cloudflare') {
      s3Draft.region = 'auto'
      lastAutoRegion.value = 'auto'
    }

    const endpoint = buildProviderEndpoint(
      selectedProvider.value,
      s3Draft.region || selectedProviderMeta.value.defaultRegion,
    )
    if (endpoint) {
      applySuggestedEndpoint(true)
    } else if (!resetOnProviderChange && previousAutoEndpoint && s3Draft.endpoint === previousAutoEndpoint) {
      s3Draft.endpoint = ''
      lastAutoEndpoint.value = ''
    }
  })

  // Region change → update endpoint
  watch(() => s3Draft.region, () => {
    applySuggestedEndpoint(false)
  })

  // Bucket selection → apply discovered bucket details
  watch(() => s3Draft.bucket, () => {
    const bucket = discoveredBuckets.value.find((b) => b.name === s3Draft.bucket)
    if (bucket) applyDiscoveredBucket(bucket)
  })

  // Credential change → clear discovered buckets
  watch(
    () => [selectedProvider.value, s3Draft.accessKeyId, s3Draft.secretAccessKey],
    () => {
      discoveredBuckets.value = []
      bucketDiscoveryMsg.value = ''
    },
  )

  const initialProvider = selectedProviderMeta.value
  if (!s3Draft.region.trim() && initialProvider.defaultRegion) {
    s3Draft.region = initialProvider.defaultRegion
    lastAutoRegion.value = initialProvider.defaultRegion
  }
  applySuggestedEndpoint(false)

  // ── Public methods ─────────────────────────────────────────────────────────

  function buildS3Config(): S3Config {
    return settingsStore.getS3ConfigSnapshot({
      ...s3Draft,
      enabled: true,
      syncEnabled: true,
    })
  }

  function validateConfig(opts?: { requireBucket?: boolean }): boolean {
    if (!s3Draft.accessKeyId.trim()) {
      notificationService.error(`${t('settings.s3.accessKey')} 不能为空`)
      return false
    }
    if (!s3Draft.secretAccessKey.trim()) {
      notificationService.error(`${t('settings.s3.secretKey')} 不能为空`)
      return false
    }
    if (!s3Draft.endpoint.trim()) {
      notificationService.error(`${t('settings.s3.endpoint')} 不能为空`)
      return false
    }
    if (!s3Draft.region.trim()) {
      notificationService.error(`${t('settings.s3.region')} 不能为空`)
      return false
    }
    if (opts?.requireBucket && !s3Draft.bucket.trim()) {
      notificationService.error(`${t('settings.s3.bucket')} 不能为空`)
      return false
    }
    return true
  }

  async function discoverBuckets(): Promise<void> {
    if (!validateConfig()) return

    isDiscoveringBuckets.value = true
    bucketDiscoveryMsg.value = ''

    try {
      const buckets = await settingsStore.discoverS3Buckets(
        selectedProvider.value,
        buildS3Config(),
      )
      discoveredBuckets.value = buckets.map((b: any) => ({
        name: b.name,
        region: b.region,
        endpoint: b.endpoint,
      }))

      if (discoveredBuckets.value.length > 0) {
        applyDiscoveredBucket(discoveredBuckets.value[0])
      }

      bucketDiscoveryMsg.value =
        discoveredBuckets.value.length > 0
          ? t('restoreVault.bucketsDiscovered', { count: discoveredBuckets.value.length })
          : t('restoreVault.noBucketsDiscovered')
    } catch (error: any) {
      telemetryStore.capture('storage_bucket_discovery_failed', 'diagnostic', {
        provider: selectedProvider.value,
        message: error?.message || 'Unknown error',
      })
      notificationService.error(buildErrorText(error))
    } finally {
      isDiscoveringBuckets.value = false
    }
  }

  function buildErrorText(error: any): string {
    const suspectFields = describeSuspectFields(error?.suspectFields)
    return [
      error?.message || t('restoreVault.restoreFailed'),
      error?.hint,
      error?.detail,
      suspectFields ? `重点检查：${suspectFields}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  /**
   * Commit the current draft to the settings store.
   * Call this when the user explicitly saves (e.g. RestoreVault "next step").
   */
  function commitDraft() {
    settingsStore.setS3Config(buildS3Config())
  }

  /**
   * Reload the draft from the settings store, discarding unsaved changes.
   */
  function reloadDraft() {
    const snapshot = settingsStore.getS3ConfigSnapshot()
    Object.assign(s3Draft, snapshot)
    discoveredBuckets.value = []
    bucketDiscoveryMsg.value = ''
    lastAutoRegion.value = ''
    lastAutoEndpoint.value = ''
  }

  return {
    // state
    selectedProvider,
    s3Draft,
    discoveredBuckets,
    bucketDiscoveryMsg,
    isDiscoveringBuckets,

    // computed
    selectedProviderMeta,
    regionSelectOptions,
    providerSelectOptions,
    bucketSelectOptions,
    endpointPlaceholder,
    canDiscoverBuckets,

    // methods
    discoverBuckets,
    validateConfig,
    buildS3Config,
    buildErrorText,
    commitDraft,
    reloadDraft,
  }
}
