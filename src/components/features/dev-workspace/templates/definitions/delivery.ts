import { getAppLocale } from '@/i18n'
import { getCommonNameField, getNoteField, type TemplateDef } from './fields'

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
}

export function getDeliveryTemplates(): TemplateDef[] {
  return [
  {
    id: 'git-repository', categoryId: 'delivery', formType: 'devaccess', name: tr('Git 仓库', 'Git repository'),
    description: tr('GitHub、GitLab、Gitea 和代码仓库。', 'GitHub, GitLab, Gitea, and code repositories.'), keywords: ['git', 'github', 'gitlab', 'gitea', 'repository', '仓库'],
    tags: ['GitHub', 'GitLab', 'Gitea'], icon: 'git-branch', order: 10,
    exportProfile: 'devaccess', officialTemplate: { sampleRows: [{ name: 'Main repository', provider: 'GitHub', url: 'https://github.com/example/app', username: 'deploy-bot', secret: 'ghp_xxx', environment: 'production', status: 'active', tags: 'git,repository' }] },
    defaultValues: { accessType: 'git' }, fields: [getCommonNameField(), { key: 'provider', label: tr('代码平台', 'Code platform'), type: 'text', required: true }, { key: 'url', label: tr('仓库地址', 'Repository URL'), type: 'url', required: true }, { key: 'username', label: tr('用户名', 'Username'), type: 'text' }, { key: 'secret', label: tr('部署令牌 / PAT', 'Deploy token / PAT'), type: 'password', secret: true }, getNoteField()],
  },
  {
    id: 'cicd', categoryId: 'delivery', formType: 'devaccess', name: tr('CI / CD', 'CI / CD'),
    description: tr('构建流水线、部署令牌和发布入口。', 'Build pipelines, deployment tokens, and release entry points.'), keywords: ['ci', 'cd', 'pipeline', 'jenkins', 'actions', 'deploy', '流水线'],
    tags: ['Pipeline', 'Jenkins', 'Actions'], icon: 'workflow', order: 20,
    exportProfile: 'devaccess', officialTemplate: { sampleRows: [{ name: 'Production pipeline', provider: 'GitHub Actions', url: 'https://github.com/example/app/actions', username: 'deploy-bot', secret: 'token_xxx', environment: 'production', status: 'active', tags: 'ci,deploy' }] },
    defaultValues: { accessType: 'cicd' }, fields: [getCommonNameField(), { key: 'provider', label: tr('流水线平台', 'Pipeline platform'), type: 'text', required: true }, { key: 'url', label: tr('流水线地址', 'Pipeline URL'), type: 'url' }, { key: 'username', label: tr('部署账号', 'Deploy account'), type: 'text' }, { key: 'secret', label: tr('部署令牌', 'Deploy token'), type: 'password', secret: true }, { key: 'content', label: tr('部署参数', 'Deploy params'), type: 'textarea', secret: true }, getNoteField()],
  },
  {
    id: 'registry', categoryId: 'delivery', formType: 'devaccess', name: tr('镜像 / 包仓库', 'Image / package registry'),
    description: tr('Docker、npm、Composer 和 Maven 仓库。', 'Docker, npm, Composer, and Maven registries.'), keywords: ['registry', 'docker hub', 'npm', 'composer', 'maven', 'image registry', '仓库'],
    tags: ['Docker', 'npm', 'Maven'], icon: 'package', order: 30,
    exportProfile: 'devaccess', officialTemplate: { sampleRows: [{ name: 'Production registry', provider: 'Harbor', url: 'https://harbor.example.com', username: 'robot$deploy', secret: 'robot-token', environment: 'production', status: 'active', tags: 'registry,docker' }] },
    defaultValues: { accessType: 'registry' }, fields: [getCommonNameField(), { key: 'provider', label: tr('仓库类型', 'Registry type'), type: 'text', required: true }, { key: 'url', label: tr('仓库地址', 'Registry URL'), type: 'url', required: true }, { key: 'username', label: tr('用户名', 'Username'), type: 'text' }, { key: 'secret', label: tr('密码 / 令牌', 'Password / token'), type: 'password', secret: true }, getNoteField()],
  },
  {
    id: 'environment-config', categoryId: 'delivery', formType: 'devaccess', name: tr('环境变量 / 配置文件', 'Environment variables / config files'),
    description: tr('.env、应用配置和部署参数模板。', '.env, app config, and deployment parameter templates.'), keywords: ['env', '.env', 'environment variables', 'config file', 'yaml', 'json', '配置文件'],
    tags: ['.env', 'YAML', 'JSON'], icon: 'file-cog', order: 40,
    defaultValues: { accessType: 'env' }, fields: [getCommonNameField(), { key: 'content', label: tr('配置内容', 'Config content'), type: 'textarea', secret: true }, getNoteField()],
    exportProfile: 'env-file',
    officialTemplate: { sampleRows: [{ name: 'Production env vars', content: 'APP_ENV=production\nDATABASE_URL=', environment: 'production', status: 'active', tags: 'env,config' }] },
  },
  {
    id: 'ssh-config', categoryId: 'delivery', formType: 'devaccess', name: tr('SSH 配置', 'SSH config'),
    description: tr('SSH 主机别名、跳板机和客户端配置。', 'SSH host aliases, jump hosts, and client config.'), keywords: ['ssh config', 'host alias', 'proxyjump', 'jump host', '别名'],
    tags: ['SSH Config', 'ProxyJump'], icon: 'terminal-square', order: 50,
    exportProfile: 'ssh-config',
    officialTemplate: { sampleRows: [{ name: 'Production SSH config', content: 'Host production\n  HostName 10.0.0.8\n  User root', environment: 'production', status: 'active', tags: 'ssh,config' }] },
    defaultValues: { accessType: 'sshconfig' }, fields: [getCommonNameField(), { key: 'content', label: tr('SSH 配置', 'SSH config'), type: 'textarea', secret: true }, getNoteField()],
  },
  ]
}
