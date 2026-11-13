import type {
  ConfigItem,
  DevWorkspaceData,
  MetaData,
} from '@/stores/devWorkspace'
import { getAppLocale } from '@/i18n'
import { DEV_WORKSPACE_SCHEMA_VERSION } from './migrations'

const now = Date.now()
const day = 24 * 60 * 60 * 1000
const projectId = 'preview-project'
const workspaceId = `project:${projectId}`

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
}

const base = (id: string, name: string, templateId: string, categoryId: string, type: ConfigItem['type']) => ({
  id,
  name,
  type,
  templateId,
  categoryId,
  environment: 'production' as const,
  status: 'active' as const,
  tags: [tr('验收数据', 'Preview data')],
  fields: {},
  workspaceId,
  projectId,
  createdAt: now - 30 * day,
  updatedAt: now - day,
  lifecycleEvents: [{ id: `${id}-created`, type: 'created' as const, timestamp: now - 30 * day }],
})

function buildPreviewItems(): ConfigItem[] {
  return [
  {
    ...base('preview-website', tr('Nokuo 生产站', 'Nokuo production site'), 'project-website', 'project-entry', 'website'),
    type: 'website',
    fields: { websiteType: 'production', url: 'https://example.com', note: tr('开发验收网址', 'Development preview URL') },
  },
  {
    ...base('preview-database', tr('生产 PostgreSQL', 'Production PostgreSQL'), 'database', 'infrastructure', 'database'),
    type: 'database',
    fields: { dbType: 'postgresql', host: 'db.internal.example', port: 5432, database: 'nokuo_prod', username: 'nokuo_app', password: 'preview-password' },
  },
  {
    ...base('preview-credential', tr('阿里云部署凭证', 'Alibaba Cloud deploy credential'), 'access-credential', 'credentials', 'apikey'),
    type: 'apikey',
    status: 'rotation-due', rotationIntervalDays: 90, lastRotatedAt: now - 91 * day, nextRotationAt: now - day,
    tags: [tr('验收数据', 'Preview data'), 'AccessKey'],
    fields: { credentialMode: 'access-key', provider: 'Aliyun', key: 'LTAI-preview', secret: 'preview-secret', endpoint: 'https://ecs.aliyuncs.com' },
  },
  {
    ...base('preview-ai', tr('OpenAI 开发环境', 'OpenAI development environment'), 'ai-provider', 'external-services', 'aiprovider'),
    type: 'aiprovider',
    environment: 'development', fields: { provider: 'openai', apiKey: 'sk-preview', endpoint: 'https://api.openai.com/v1', defaultModel: 'gpt-4o' },
  },
  {
    ...base('preview-git', tr('主仓库', 'Main repository'), 'git-repository', 'delivery', 'devaccess'),
    type: 'devaccess',
    fields: { accessType: 'git', provider: 'GitHub', url: 'https://github.com/example/nokuo', username: 'deploy-bot', secret: 'ghp_preview', content: '', note: '' },
  },
  ]
}

export function createDevWorkspacePreviewState(): { meta: MetaData; workspaceData: DevWorkspaceData } {
  const project = {
    id: projectId,
    name: tr('开发验收项目', 'Preview project'),
    affiliation: '',
    projectType: 'internal' as const,
    tags: [tr('预览', 'Preview')],
    notes: JSON.stringify({
      type: 'doc',
      content: [{
        type: 'paragraph',
        content: [{ type: 'text', text: tr('仅存在于浏览器内存中的开发验收数据', 'Development preview data stored only in browser memory') }],
      }],
    }),
    archived: false,
    createdAt: now - 60 * day,
    updatedAt: now,
  }

  return {
    meta: {
      projects: [project],
      recentProjectIds: [projectId],
    },
    workspaceData: {
      schemaVersion: DEV_WORKSPACE_SCHEMA_VERSION,
      projects: [project],
      personalItems: [],
      projectItems: { [projectId]: structuredClone(buildPreviewItems()) },
      customTemplates: [],
    },
  }
}
