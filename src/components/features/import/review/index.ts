import type { ConfigItem } from '@/stores/devWorkspace'
import { t } from '@/i18n'
import { getConfigTypeLabel, type ConfigDraftPayload } from '../../dev-workspace/devWorkspaceSchema'
import { getFieldLabel } from '../../dev-workspace/paste-recognition/dictionaries'
import { getConfigTemplate, isSensitiveTemplateField, isTemplateFieldVisible } from '../../dev-workspace/templates'
import { validateTemplateDraft } from '../../dev-workspace/templates/validation'
import type {
  ImportDraft,
  ImportDuplicateMatch,
  ImportPreviewField,
  ImportReviewItem,
  ImportValidationIssue,
} from '../types'
import { getUrlHostFromText, normalizeImportText } from '../utils'

function readConfigValue(item: ConfigDraftPayload | ConfigItem, key: string) {
  const fields = item.fields as Record<string, unknown> | undefined
  if (fields && Object.prototype.hasOwnProperty.call(fields, key)) return fields[key]
  return (item as unknown as Record<string, unknown>)[key]
}

export function buildImportReviewItems(
  drafts: ImportDraft[],
  existingItems: ConfigItem[],
): ImportReviewItem[] {
  return drafts.map((draft) => buildImportReviewItem(draft, existingItems))
}

export function canSubmitImportReview(items: ImportReviewItem[]) {
  const actionable = items.filter((item) => item.status === 'valid')
  if (actionable.length === 0) return false
  return actionable.every((item) => item.resolution !== null)
}

function buildImportReviewItem(
  sourceDraft: ImportDraft,
  existingItems: ConfigItem[],
): ImportReviewItem {
  const issues: ImportValidationIssue[] = []
  const summary = sourceDraft.draft ? buildDraftSummary(sourceDraft.draft) : sourceDraft.unsupportedReason || t('devWorkspace.importReview.unsupportedRow')

  if (!sourceDraft.draft) {
    issues.push({
      code: 'unsupported',
      severity: 'warning',
      message: sourceDraft.unsupportedReason || t('devWorkspace.importReview.unsupportedRecord'),
    })
    return {
      id: sourceDraft.id,
      sourceKind: sourceDraft.sourceKind,
      sourceLabel: sourceDraft.sourceLabel,
      source: sourceDraft.source,
      draft: null,
      targetType: sourceDraft.targetType,
      targetTemplateId: sourceDraft.targetTemplateId,
      providedFields: sourceDraft.providedFields,
      issues,
      previewFields: [],
      status: 'unsupported',
      resolution: 'skip',
      targetItemId: null,
      summary,
    }
  }

  for (const warning of sourceDraft.warnings) {
    issues.push({
      code: 'warning',
      severity: 'warning',
      message: warning,
    })
  }

  const requiredIssues = getRequiredFieldIssues(sourceDraft.draft, sourceDraft.providedFields)
  issues.push(...requiredIssues)

  const validationMessage = validateTemplateDraft(sourceDraft.draft as Record<string, any>)
  if (validationMessage) {
    issues.push({
      code: 'invalid',
      severity: 'error',
      message: validationMessage,
    })
  }

  const hasError = issues.some((issue) => issue.severity === 'error')
  const duplicate = hasError ? undefined : findDuplicate(sourceDraft.draft, existingItems)
  let resolution: ImportReviewItem['resolution'] = 'create'
  let targetItemId: string | null = null

  if (duplicate?.kind === 'strong') {
    resolution = null
    targetItemId = duplicate.itemId
    issues.push({
      code: 'duplicate',
      severity: 'warning',
      message: duplicate.message,
    })
  } else if (duplicate?.kind === 'potential') {
    issues.push({
      code: 'potential-duplicate',
      severity: 'warning',
      message: duplicate.message,
    })
  }

  return {
    id: sourceDraft.id,
    sourceKind: sourceDraft.sourceKind,
    sourceLabel: sourceDraft.sourceLabel,
    source: sourceDraft.source,
    draft: sourceDraft.draft,
    targetType: sourceDraft.targetType,
    targetTemplateId: sourceDraft.targetTemplateId,
    providedFields: sourceDraft.providedFields,
    issues,
    duplicate,
    previewFields: buildImportPreviewFields(sourceDraft.draft, sourceDraft.providedFields, duplicate?.existingItem),
    status: hasError ? 'invalid' : 'valid',
    resolution: hasError ? 'skip' : resolution,
    targetItemId,
    summary,
  }
}

function getRequiredFieldIssues(draft: ConfigDraftPayload, providedFields: string[]) {
  const issues: ImportValidationIssue[] = []
  const hasField = (field: string) => providedFields.includes(field) && normalizeImportText(readConfigValue(draft, field))
  const template = getConfigTemplate(draft.templateId)

  if (template) {
    for (const field of template.fields) {
      if (!field.required || !isTemplateFieldVisible(field, draft.fields) || hasField(field.key)) continue
      pushRequiredIssue(issues, field.key, field.label)
    }

    if (template.formType === 'devaccess' && !hasField('provider') && !hasField('url') && !hasField('content')) {
      issues.push({
        code: 'missing-required',
        severity: 'error',
        message: t('devWorkspace.importReview.devAccessRequiresAny'),
      })
    }
    return issues
  }

  switch (draft.type) {
    case 'website':
      if (!hasField('url')) pushRequiredIssue(issues, 'url', t('devWorkspace.importReview.fieldLabels.url'))
      break
    case 'panel':
      if (!hasField('url')) pushRequiredIssue(issues, 'url', t('devWorkspace.importReview.fieldLabels.panelUrl'))
      if (!hasField('username')) pushRequiredIssue(issues, 'username', t('devWorkspace.importReview.fieldLabels.loginAccount'))
      break
    case 'account':
      if (!hasField('username')) pushRequiredIssue(issues, 'username', t('devWorkspace.importReview.fieldLabels.username'))
      if (!hasField('password')) pushRequiredIssue(issues, 'password', t('devWorkspace.importReview.fieldLabels.password'))
      break
    case 'database':
      if (!hasField('host')) pushRequiredIssue(issues, 'host', t('devWorkspace.importReview.fieldLabels.host'))
      if (!hasField('database')) pushRequiredIssue(issues, 'database', t('devWorkspace.importReview.fieldLabels.databaseName'))
      if (!hasField('username')) pushRequiredIssue(issues, 'username', t('devWorkspace.importReview.fieldLabels.username'))
      break
    case 'server':
      if (!hasField('host')) pushRequiredIssue(issues, 'host', t('devWorkspace.importReview.fieldLabels.host'))
      if (!hasField('username')) pushRequiredIssue(issues, 'username', t('devWorkspace.importReview.fieldLabels.username'))
      break
    case 'apikey':
      if (!hasField('provider')) pushRequiredIssue(issues, 'provider', t('devWorkspace.importReview.fieldLabels.provider'))
      if (!hasField('key')) pushRequiredIssue(issues, 'key', t('devWorkspace.importReview.fieldLabels.apiKey'))
      break
    case 'aiprovider':
      if (!hasField('provider')) pushRequiredIssue(issues, 'provider', t('devWorkspace.importReview.fieldLabels.aiProvider'))
      if (!hasField('apiKey')) pushRequiredIssue(issues, 'apiKey', t('devWorkspace.importReview.fieldLabels.apiKey'))
      break
    case 'platform':
      if (!hasField('provider')) pushRequiredIssue(issues, 'provider', t('devWorkspace.importReview.fieldLabels.platformName'))
      break
    case 'devaccess':
      if (!hasField('provider') && !hasField('url') && !hasField('content')) {
        issues.push({
          code: 'missing-required',
          severity: 'error',
          message: t('devWorkspace.importReview.messages.devAccessRequiresAny'),
        })
      }
      break
  }

  return issues
}

function pushRequiredIssue(issues: ImportValidationIssue[], field: string, label: string) {
  issues.push({
    code: 'missing-required',
    severity: 'error',
    field,
    message: t('devWorkspace.importReview.fieldRequired', { field: label }),
  })
}

function findDuplicate(draft: ConfigDraftPayload, existingItems: ConfigItem[]): ImportDuplicateMatch | undefined {
  const sameTypeItems = existingItems.filter((item) => item.type === draft.type)
  const strongKey = buildIdentityKey(draft)
  if (strongKey) {
    const matched = sameTypeItems.find((item) => buildIdentityKey(item) === strongKey)
    if (matched) {
      return {
        kind: 'strong',
        itemId: matched.id,
        itemName: matched.name,
        message: t('devWorkspace.importReview.strongDuplicate', { name: matched.name }),
        existingItem: matched,
      }
    }
  }

  const normalizedName = normalizeImportText(draft.name).toLowerCase()
  if (normalizedName) {
    const matched = sameTypeItems.find((item) => normalizeImportText(item.name).toLowerCase() === normalizedName)
    if (matched) {
      return {
        kind: 'potential',
        itemId: matched.id,
        itemName: matched.name,
        message: t('devWorkspace.importReview.potentialDuplicate', { name: matched.name }),
        existingItem: matched,
      }
    }
  }

  return undefined
}

function buildIdentityKey(item: ConfigDraftPayload | ConfigItem) {
  const values = getIdentityValues(item)
  if (values.some((value) => !normalizeImportText(value))) {
    return null
  }
  return values.map((value) => normalizeImportText(value).toLowerCase()).join('::')
}

function getIdentityValues(item: ConfigDraftPayload | ConfigItem) {
  const field = (key: string) => normalizeImportText(readConfigValue(item, key))
  switch (item.type) {
    case 'website':
      return [field('url')]
    case 'panel':
      return [field('url'), field('username')]
    case 'account':
      return [field('loginUrl') || getUrlHostFromText(field('loginUrl')), field('username')]
    case 'database':
      return [field('host'), field('port'), field('database'), field('username')]
    case 'server':
      return [field('host'), field('port'), field('username')]
    case 'apikey':
      return [field('provider'), field('endpoint'), field('key')]
    case 'aiprovider':
      return [field('provider'), field('endpoint'), field('defaultModel')]
    case 'platform':
      return [field('platformType'), field('provider'), field('consoleUrl')]
    case 'devaccess':
      return [field('accessType'), field('provider'), field('url'), field('username')]
    default:
      return []
  }
}

function buildDraftSummary(draft: ConfigDraftPayload) {
  const title = `${getConfigTypeLabel(draft.type)} · ${draft.name || t('devWorkspace.importReview.untitled')}`
  const values: string[] = []
  const field = (key: string) => normalizeImportText(readConfigValue(draft, key))

  switch (draft.type) {
    case 'website':
      values.push(field('url'))
      break
    case 'panel':
      values.push(field('url'), field('username'))
      break
    case 'account':
      values.push(field('loginUrl'), field('username'))
      break
    case 'database':
      values.push(`${field('host')}:${field('port')}`, field('database'), field('username'))
      break
    case 'server':
      values.push(`${field('host')}:${field('port')}`, field('username'))
      break
    case 'apikey':
      values.push(field('provider'), field('endpoint'))
      break
    case 'aiprovider':
      values.push(field('provider'), field('defaultModel'))
      break
    case 'platform':
      values.push(field('provider'), field('consoleUrl'))
      break
    case 'devaccess':
      values.push(field('provider'), field('url'))
      break
  }

  return [title, ...values.filter(Boolean)].join(' · ')
}

function getImportFieldLabel(field: string) {
  const known = [
    'name', 'type', 'note', 'websiteType', 'url', 'panelType', 'username', 'password', 'accountType', 'loginUrl',
    'systemName', 'mfaNote', 'dbType', 'host', 'port', 'database', 'serverType', 'authType', 'privateKey', 'provider',
    'key', 'secret', 'endpoint', 'apiKey', 'defaultModel', 'platformType', 'consoleUrl', 'credential', 'metadata',
    'accessType', 'content',
  ]
  if (known.includes(field)) return getFieldLabel(field as Parameters<typeof getFieldLabel>[0])
  return field
}

const sensitiveImportFieldKeys = new Set([
  'password',
  'key',
  'secret',
  'apiKey',
  'privateKey',
  'credential',
  'metadata',
])

function buildImportPreviewFields(
  draft: ConfigDraftPayload,
  providedFields: string[],
  existingItem?: ConfigItem,
): ImportPreviewField[] {
  const fieldKeys = Array.from(new Set(['name', ...providedFields]))
    .filter((field) => readConfigValue(draft, field) !== undefined)

  return fieldKeys.map((field) => {
    const newValue = formatImportPreviewValue(readConfigValue(draft, field))
    const existingValue = existingItem ? readConfigValue(existingItem, field) : undefined
    const oldValue = existingValue !== undefined ? formatImportPreviewValue(existingValue) : undefined

    return {
      key: field,
      label: getConfigTemplate(draft.templateId)?.fields.find((item) => item.key === field)?.label || getImportFieldLabel(field),
      newValue,
      oldValue,
      sensitive: isSensitiveImportField(field) || isSensitiveTemplateField(getConfigTemplate(draft.templateId)?.fields.find((item) => item.key === field)),
      changed: oldValue === undefined ? true : oldValue !== newValue,
    }
  })
}

function isSensitiveImportField(field: string) {
  if (sensitiveImportFieldKeys.has(field)) return true
  return /password|secret|token|apikey|privatekey/i.test(field)
}

function formatImportPreviewValue(value: unknown) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeImportText(item)).filter(Boolean).join(', ')
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, current]) => normalizeImportText(current))
    if (entries.length === 0) return ''
    return JSON.stringify(Object.fromEntries(entries))
  }
  return normalizeImportText(value)
}
