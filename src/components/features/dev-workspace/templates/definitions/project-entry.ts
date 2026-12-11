import { getAppLocale } from '@/i18n'
import { getCommonNameField, getNoteField, type TemplateDef } from './fields'

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
}

export function getProjectEntryTemplates(): TemplateDef[] {
  return [
  {
    id: 'project-website', categoryId: 'project-entry', formType: 'website', name: tr('项目网址', 'Project website'),
    description: tr('生产站、测试站、API 文档和状态页。', 'Production sites, staging sites, API docs, and status pages.'), keywords: ['website', 'url', 'api', 'docs', 'status page', '网址', '文档', '状态页'],
    tags: ['Production', 'Staging', 'API'], icon: 'globe', order: 10,
    capabilities: ['test-url'],
    exportProfile: 'website',
    officialTemplate: {
      fileSlug: 'project-website',
      sampleRows: [
        { name: 'Production site', url: 'https://www.example.com', note: 'Main site', environment: 'production', status: 'active', tags: 'official,public' },
      ],
    },
    defaultValues: { websiteType: 'production' },
    fields: [getCommonNameField(), { key: 'url', label: tr('网址', 'URL'), type: 'url', required: true }, getNoteField()],
  },
  {
    id: 'admin-panel', categoryId: 'project-entry', formType: 'panel', name: tr('管理面板', 'Admin panel'),
    description: tr('业务后台、服务器面板和运维入口。', 'Business dashboards, server panels, and ops entry points.'), keywords: ['admin', 'bt', '1panel', 'aapanel', 'cpanel', '后台', '面板'],
    tags: ['Admin panel', 'BT', '1Panel'], icon: 'panel-top', order: 20,
    capabilities: ['test-url'],
    exportProfile: 'panel',
    officialTemplate: {
      fileSlug: 'admin-panel',
      sampleRows: [
        { name: '1Panel admin', url: 'https://panel.example.com:8443', username: 'admin', password: 'ChangeMe123!', note: 'Server panel entry', environment: 'production', status: 'active', tags: 'ops,panel' },
      ],
    },
    fields: [getCommonNameField(), { key: 'url', label: tr('后台地址', 'Admin URL'), type: 'url', required: true }, { key: 'username', label: tr('用户名', 'Username'), type: 'text' }, { key: 'password', label: tr('密码', 'Password'), type: 'password', secret: true }, getNoteField()],
  },
  {
    id: 'domain-dns', categoryId: 'project-entry', formType: 'website', name: tr('域名 / DNS', 'Domain / DNS'),
    description: tr('域名注册、DNS 托管和解析入口。', 'Domain registration, DNS hosting, and resolution entry points.'), keywords: ['domain', 'dns', 'resolution', 'nameserver', 'cloudflare', '域名', '解析'],
    tags: ['Domain', 'DNS', 'Resolution'], icon: 'network', order: 30,
    capabilities: ['test-url'], exportProfile: 'website',
    officialTemplate: { sampleRows: [{ name: 'Production domain', domain: 'example.com', registrar: 'NameSilo', dnsProvider: 'Cloudflare', nameservers: 'alice.ns.cloudflare.com\nbob.ns.cloudflare.com', consoleUrl: 'https://dash.cloudflare.com', note: 'DNS hosting entry', environment: 'production', status: 'active', tags: 'domain,dns' }] },
    defaultValues: { websiteType: 'custom' },
    fields: [getCommonNameField(), { key: 'domain', label: tr('域名', 'Domain'), type: 'text', required: true }, { key: 'registrar', label: tr('注册商', 'Registrar'), type: 'text' }, { key: 'dnsProvider', label: tr('DNS 服务商', 'DNS provider'), type: 'text' }, { key: 'nameservers', label: 'Nameservers', type: 'textarea' }, { key: 'consoleUrl', label: tr('管理地址', 'Admin URL'), type: 'url' }, getNoteField()],
  },
  {
    id: 'tls-certificate', categoryId: 'project-entry', formType: 'devaccess', name: tr('SSL / TLS 证书', 'SSL / TLS certificate'),
    description: tr('证书、私钥、签发方和过期信息。', 'Certificates, private keys, issuers, and expiration info.'), keywords: ['ssl', 'tls', 'https', 'certificate', 'private key', '证书', '私钥'],
    tags: ['HTTPS', 'Certificate', 'Private key'], icon: 'badge-check', order: 40,
    exportProfile: 'tls-certificate',
    officialTemplate: { sampleRows: [{ name: 'example.com certificate', content: '-----BEGIN CERTIFICATE-----', secret: '-----BEGIN PRIVATE KEY-----', expiresAt: '2027-01-01', environment: 'production', status: 'active', tags: 'tls,certificate' }] },
    defaultValues: { accessType: 'custom' },
    fields: [getCommonNameField(), { key: 'content', label: tr('证书内容', 'Certificate content'), type: 'textarea', secret: true, accept: '.pem,.crt,.txt' }, { key: 'secret', label: tr('私钥', 'Private key'), type: 'textarea', secret: true, accept: '.pem,.key,.txt' }, getNoteField()],
  },
  ]
}
