import type { ConfigType } from '@/stores/devWorkspace'
import { t } from '@/i18n'
import {
  ACCESS_TYPE_KEYWORDS,
  ACCOUNT_KEYWORDS,
  AI_PROVIDER_KEYWORDS,
  PANEL_KEYWORDS,
  WEBSITE_KEYWORDS,
  getTypeLabel,
} from './dictionaries'
import type {
  Evidence,
  ParsedPasteDraftFields,
  PasteRecognitionWarning,
  RecognitionCandidate,
} from './types'

function hasEvidence(evidence: Evidence[], predicate: (item: Evidence) => boolean): boolean {
  return evidence.some(predicate)
}

function includesAny(patterns: RegExp[], text: string): boolean {
  return patterns.some((pattern) => pattern.test(text))
}

function toConfidence(score: number, hasMissingRequired: boolean): number {
  const confidence = Math.min(95, Math.max(55, Math.round(48 + score * 1.25)))
  return hasMissingRequired ? Math.min(confidence, 72) : confidence
}

function createScore(type: ConfigType, score: number, reasons: string[], fields: ParsedPasteDraftFields): RecognitionCandidate {
  const missing = getMissingRequiredFields(type, fields)
  return {
    type,
    score,
    confidence: toConfidence(score, missing.length > 0),
    reason: reasons.join('; ') || t('devWorkspace.pasteRecognitionMessages.usingFallbackType'),
  }
}

function getMissingRequiredFields(type: ConfigType, fields: ParsedPasteDraftFields): Array<keyof ParsedPasteDraftFields> {
  const missing = (required: Array<keyof ParsedPasteDraftFields>) => required.filter((field) => !fields[field])
  switch (type) {
    case 'database':
      return missing(['database', 'username'])
    case 'server':
      return missing(['host', 'username'])
    case 'panel':
      return missing(['url', 'username'])
    case 'account':
      return missing(['username', 'password'])
    case 'website':
      return missing(['url'])
    case 'apikey':
      return (['provider', 'apiKey'] as Array<keyof ParsedPasteDraftFields>).filter((field) => !fields[field] && !(field === 'apiKey' && fields.key))
    case 'aiprovider':
      return (['apiKey'] as Array<keyof ParsedPasteDraftFields>).filter((field) => !fields[field] && !(field === 'apiKey' && fields.key))
    case 'platform':
      return fields.provider || fields.name ? [] : ['provider']
    case 'devaccess':
      return fields.provider || fields.url || fields.content ? [] : ['provider']
    default:
      return []
  }
}

export function scoreRecognition(
  fields: ParsedPasteDraftFields,
  evidence: Evidence[],
  rawText: string,
): { candidates: RecognitionCandidate[]; warnings: PasteRecognitionWarning[] } {
  const text = `${rawText} ${fields.name || ''} ${fields.provider || ''} ${fields.url || ''} ${fields.consoleUrl || ''}`
  const candidates: RecognitionCandidate[] = []
  const addCandidate = (type: ConfigType, score: number, reasons: string[]) => {
    if (score > 0) candidates.push(createScore(type, score, reasons, fields))
  }

  const dbReasons: string[] = []
  let dbScore = 0
  if (fields.dbType || fields.database) { dbScore += 28; dbReasons.push('Detected database fields') }
  if (fields.host && fields.database) { dbScore += 24; dbReasons.push('Detected host and database name') }
  if (hasEvidence(evidence, (item) => item.extractor.includes('connection') && ['dbType', 'database'].includes(item.field))) {
    dbScore += 22; dbReasons.push('Detected database connection string')
  }
  if (/mysql|mariadb|postgres|postgresql|mongodb|sqlite|oracle|sqlserver|mssql|redis|数据库|库名|连接串|database_url/i.test(text)) {
    dbScore += 14; dbReasons.push('Detected database keywords')
  }
  addCandidate('database', dbScore, dbReasons)

  const serverReasons: string[] = []
  let serverScore = 0
  if (fields.privateKey) { serverScore += 35; serverReasons.push('Detected private key') }
  if (fields.serverType) { serverScore += 20; serverReasons.push('Detected server type') }
  if (fields.host && (fields.username || fields.password || fields.privateKey)) {
    serverScore += 34; serverReasons.push('Detected host and login info')
  } else if (fields.host && !fields.database && !fields.url) {
    serverScore += 12; serverReasons.push('Detected host address')
  }
  if (/ssh|hostname|identityfile|authorized_keys|私钥|公钥|服务器|主机/i.test(text)) {
    serverScore += 16; serverReasons.push('Detected SSH or server keywords')
  }
  addCandidate('server', serverScore, serverReasons)

  const panelReasons: string[] = []
  let panelScore = 0
  if (fields.panelType) { panelScore += 24; panelReasons.push('Detected panel type') }
  if (fields.consoleUrl) { panelScore += 20; panelReasons.push('Detected console or admin URL') }
  if ((fields.url || fields.consoleUrl) && (fields.username || fields.password)) {
    panelScore += includesAny([/面板|panel|控制台|后台|console|admin/i], text) ? 24 : 14
    panelReasons.push('Detected panel-style login structure')
  }
  if (PANEL_KEYWORDS.some((item) => item.pattern.test(text)) || /面板|控制台|后台/i.test(text)) {
    panelScore += 18; panelReasons.push('Detected panel keywords')
  }
  addCandidate('panel', panelScore, panelReasons)

  const accountReasons: string[] = []
  let accountScore = 0
  if (fields.username && fields.password) { accountScore += 30; accountReasons.push('Detected account and password') }
  if (fields.loginUrl || (fields.url && (fields.username || fields.password))) {
    accountScore += 18; accountReasons.push('Detected login URL and credentials')
  }
  if (fields.accountType || ACCOUNT_KEYWORDS.some((item) => item.pattern.test(text))) {
    accountScore += 10; accountReasons.push('Detected account keywords')
  }
  addCandidate('account', accountScore, accountReasons)

  const websiteReasons: string[] = []
  let websiteScore = 0
  if (fields.url && !fields.username && !fields.password && !fields.database && !fields.host && !fields.apiKey && !fields.key && !fields.secret && !fields.endpoint) {
    websiteScore += 30; websiteReasons.push('Only URL detected')
  } else if (fields.url) {
    websiteScore += 8; websiteReasons.push('Detected URL')
  }
  if (fields.websiteType || WEBSITE_KEYWORDS.some((item) => item.pattern.test(text))) {
    websiteScore += 10; websiteReasons.push('Detected website-type keywords')
  }
  addCandidate('website', websiteScore, websiteReasons)

  const apiReasons: string[] = []
  let apiScore = 0
  if (fields.apiKey || fields.key || fields.secret) { apiScore += 32; apiReasons.push('Detected API key or secret') }
  if ((fields.key || fields.apiKey) && fields.secret) { apiScore += 14; apiReasons.push('Detected key/secret pair') }
  if (fields.endpoint) { apiScore += 8; apiReasons.push('Detected endpoint') }
  addCandidate('apikey', apiScore, apiReasons)

  const aiReasons: string[] = []
  let aiScore = 0
  if (AI_PROVIDER_KEYWORDS.some((item) => item.pattern.test(text)) && (fields.apiKey || fields.key || fields.secret)) {
    aiScore += 38; aiReasons.push('Detected AI provider and key')
  }
  if (fields.provider && fields.apiKey && AI_PROVIDER_KEYWORDS.some((item) => item.pattern.test(fields.provider || ''))) {
    aiScore += 18; aiReasons.push('Provider matches an AI provider')
  }
  addCandidate('aiprovider', aiScore, aiReasons)

  const platformReasons: string[] = []
  let platformScore = 0
  if (fields.provider && (fields.key || fields.secret || fields.apiKey)) {
    platformScore += 24; platformReasons.push('Detected platform and credentials')
  }
  if (/小程序|appid|appsecret|微信|wechat|公众号|支付|短信|推送|captcha/i.test(text)) {
    platformScore += 24; platformReasons.push('Detected third-party platform keywords')
  }
  if (/小程序|appid|appsecret|微信|wechat/i.test(text) && (fields.key || fields.secret || fields.apiKey)) {
    platformScore += 24; platformReasons.push('Detected platform application credentials')
  }
  if (fields.consoleUrl && fields.provider) {
    platformScore += 8; platformReasons.push('Detected platform console')
  }
  addCandidate('platform', platformScore, platformReasons)

  const devReasons: string[] = []
  let devScore = 0
  if (fields.accessType || ACCESS_TYPE_KEYWORDS.some((item) => item.pattern.test(text))) {
    devScore += 28; devReasons.push('Detected dev-access keywords')
  }
  if ((fields.secret || fields.key || fields.apiKey) && /git|github|gitlab|registry|harbor|npm|pnpm|yarn|\.env|env\b/i.test(text)) {
    devScore += 18; devReasons.push('Detected dev-access credentials')
  }
  if (fields.content && /\.env|ssh config|config|template/i.test(text)) {
    devScore += 18; devReasons.push('Detected config content')
  }
  addCandidate('devaccess', devScore, devReasons)

  if (candidates.length === 0) {
    // No structured extractor matched — do not fall back to guessing.
    // Return empty candidates so the caller can surface "unrecognized" to the user.
    candidates.push(createScore('devaccess', 0, ['No structured config features detected'], fields))
  }

  candidates.sort((left, right) => {
    const confidenceDelta = right.confidence - left.confidence
    if (confidenceDelta) return confidenceDelta
    return right.score - left.score
  })
  const warnings: PasteRecognitionWarning[] = []
  const winner = candidates[0]
  const missing = getMissingRequiredFields(winner.type, fields)
  if (missing.length > 0) {
    warnings.push({
      type: 'missing-required',
      message: t('devWorkspace.pasteRecognitionMessages.missingRequired', {
        type: getTypeLabel(winner.type),
        fields: missing.join(', '),
      }),
    })
  }
  if (winner.confidence < 65) {
    warnings.push({
      type: 'low-confidence',
      message: t('devWorkspace.pasteRecognitionMessages.lowConfidence'),
    })
  }

  return { candidates: candidates.slice(0, 4), warnings }
}
