import { getAppLocale } from '@/i18n'
import { getCommonNameField, getNoteField, type TemplateDef } from './fields'
import { getCloudProviders } from './providers'

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
}

export function getInfrastructureTemplates(): TemplateDef[] {
  return [
  {
    id: 'database', categoryId: 'infrastructure', formType: 'database', name: tr('数据库', 'Database'),
    description: tr('MySQL、PostgreSQL、MongoDB 等连接信息。', 'MySQL, PostgreSQL, MongoDB, and similar connection info.'), keywords: ['mysql', 'postgresql', 'mongodb', 'sqlserver', 'oracle', 'database', '数据库'],
    tags: ['MySQL', 'PostgreSQL', 'MongoDB'], icon: 'database', order: 10,
    exportProfile: 'database',
    officialTemplate: {
      fileSlug: 'database',
      sampleRows: [
        { name: 'Production PostgreSQL', dbType: 'postgresql', host: 'db.example.com', port: 5432, database: 'app_prod', username: 'app_user', password: 'ChangeMe123!', note: 'Primary database', environment: 'production', status: 'active', tags: 'db,postgres', relatedDocIds: '' },
      ],
    },
    defaultValues: { dbType: 'mysql', port: 3306 },
    fields: [getCommonNameField(), { key: 'dbType', label: tr('数据库类型', 'Database type'), type: 'select', required: true, options: [
      { label: 'MySQL', value: 'mysql' },
      { label: 'PostgreSQL', value: 'postgresql' },
      { label: 'MongoDB', value: 'mongodb' },
      { label: 'SQLite', value: 'sqlite' },
      { label: 'Oracle', value: 'oracle' },
      { label: 'SQL Server', value: 'sqlserver' },
      { label: tr('其他', 'Other'), value: 'other' },
    ] }, { key: 'host', label: tr('主机', 'Host'), type: 'text', required: true, visibleWhen: { field: 'dbType', notEquals: 'sqlite' } }, { key: 'port', label: tr('端口', 'Port'), type: 'number', visibleWhen: { field: 'dbType', notEquals: 'sqlite' } }, { key: 'database', label: tr('数据库名', 'Database'), type: 'text', required: true, visibleWhen: { field: 'dbType', notEquals: 'sqlite' } }, { key: 'filePath', label: tr('数据库路径', 'Database file path'), type: 'text', required: true, placeholder: '/data/app.db', visibleWhen: { field: 'dbType', equals: 'sqlite' } }, { key: 'username', label: tr('用户名', 'Username'), type: 'text', required: true, visibleWhen: { field: 'dbType', notEquals: 'sqlite' } }, { key: 'password', label: tr('密码', 'Password'), type: 'password', secret: true, visibleWhen: { field: 'dbType', notEquals: 'sqlite' } }, getNoteField()],
  },
  {
    id: 'server', categoryId: 'infrastructure', formType: 'server', name: tr('服务器', 'Server'),
    description: tr('云服务器、物理机和部署节点。', 'Cloud servers, bare metal hosts, and deployment nodes.'), keywords: ['server', 'host', 'vps', 'ecs', 'ssh', 'docker', 'kubernetes', 'k8s', 'container', 'cluster', '服务器', '容器', '集群'],
    tags: ['Cloud server', 'SSH', 'VPS'], icon: 'server', order: 20,
    exportProfile: 'server',
    officialTemplate: {
      fileSlug: 'server',
      sampleRows: [
        { name: 'Production SSH', serverType: 'ssh', host: '10.0.0.8', port: 22, username: 'root', authType: 'password', password: 'ChangeMe123!', note: 'Production server', environment: 'production', status: 'active', tags: 'ops,ssh', relatedDocIds: '' },
      ],
    },
    defaultValues: { serverType: 'ssh', authType: 'password', port: 22 },
    fields: [getCommonNameField(), { key: 'serverType', label: tr('服务器类型', 'Server type'), type: 'select', required: true, options: [
      { label: 'SSH', value: 'ssh' },
      { label: 'Docker', value: 'docker' },
      { label: 'Kubernetes', value: 'kubernetes' },
      { label: tr('其他', 'Other'), value: 'other' },
    ] }, { key: 'host', label: tr('主机', 'Host'), type: 'text', required: true }, { key: 'port', label: tr('端口', 'Port'), type: 'number' }, { key: 'username', label: tr('用户名', 'Username'), type: 'text', required: true, visibleWhen: { field: 'serverType', in: ['ssh', 'other'] } }, { key: 'authType', label: tr('认证方式', 'Auth type'), type: 'select', required: true, visibleWhen: { field: 'serverType', in: ['ssh', 'other'] }, options: [
      { label: tr('密码', 'Password'), value: 'password' },
      { label: tr('私钥', 'Private key'), value: 'key' },
    ] }, { key: 'password', label: tr('密码', 'Password'), type: 'password', secret: true, visibleWhen: { field: 'authType', equals: 'password', and: [{ field: 'serverType', in: ['ssh', 'other'] }] } }, { key: 'privateKey', label: tr('私钥', 'Private key'), type: 'textarea', secret: true, visibleWhen: { field: 'authType', equals: 'key', and: [{ field: 'serverType', in: ['ssh', 'other'] }] } }, getNoteField()],
  },
  {
    id: 'cache-service', categoryId: 'infrastructure', formType: 'database', name: tr('缓存 / Redis', 'Cache / Redis'),
    description: tr('Redis、Memcached 以及其他缓存连接。', 'Redis, Memcached, and other cache connections.'), keywords: ['redis', 'memcached', 'cache', '缓存'],
    tags: ['Redis', 'Memcached'], icon: 'memory-stick', order: 30,
    exportProfile: 'database',
    officialTemplate: { sampleRows: [{ name: 'Production Redis', cacheType: 'redis', host: 'redis.example.com', port: 6379, password: 'ChangeMe123!', tlsEnabled: 'false', note: 'Cache layer', environment: 'production', status: 'active', tags: 'redis,cache' }] },
    defaultValues: { dbType: 'other', cacheType: 'redis', port: 6379, tlsEnabled: 'false' },
    fields: [getCommonNameField(), { key: 'cacheType', label: tr('缓存类型', 'Cache type'), type: 'select', required: true, options: [
      { label: 'Redis', value: 'redis' },
      { label: 'Memcached', value: 'memcached' },
      { label: tr('其他', 'Other'), value: 'other' },
    ] }, { key: 'host', label: tr('主机', 'Host'), type: 'text', required: true }, { key: 'port', label: tr('端口', 'Port'), type: 'number' }, { key: 'databaseIndex', label: tr('数据库索引', 'Database index'), type: 'number', visibleWhen: { field: 'cacheType', equals: 'redis' } }, { key: 'username', label: tr('用户名', 'Username'), type: 'text', visibleWhen: { field: 'cacheType', notEquals: 'memcached' } }, { key: 'password', label: tr('密码', 'Password'), type: 'password', secret: true }, { key: 'tlsEnabled', label: 'TLS', type: 'select', options: [
      { label: tr('关闭', 'Off'), value: 'false' },
      { label: tr('开启', 'On'), value: 'true' },
    ] }, getNoteField()],
  },
  {
    id: 'object-storage', categoryId: 'infrastructure', formType: 'platform', name: tr('对象存储', 'Object storage'),
    description: tr('S3、OSS、COS、R2 以及兼容存储。', 'S3, OSS, COS, R2, and compatible storage.'), keywords: ['s3', 'oss', 'cos', 'r2', 'bucket', 'object storage', '对象存储'],
    tags: ['S3', 'OSS', 'R2'], icon: 'archive', order: 40,
    capabilities: ['test-s3'],
    exportProfile: 'object-storage',
    officialTemplate: {
      fileSlug: 'object-storage',
      sampleRows: [
        { name: 'Production R2 bucket', provider: 'Cloudflare R2', endpoint: 'https://xxx.r2.cloudflarestorage.com', region: 'auto', bucket: 'app-prod', consoleUrl: 'https://dash.cloudflare.com', note: 'Static assets bucket', environment: 'production', status: 'active', tags: 's3,storage', relatedDocIds: '' },
      ],
    },
    defaultValues: { platformType: 'cloud' },
    providers: getCloudProviders(),
    fields: [
      getCommonNameField(),
      { key: 'provider', label: tr('服务商', 'Provider'), type: 'text', required: true },
      { key: 'endpoint', label: tr('接口地址', 'Endpoint'), type: 'url', required: true },
      { key: 'region', label: tr('区域', 'Region'), type: 'text', required: true },
      { key: 'bucket', label: tr('存储桶', 'Bucket'), type: 'text', required: true },
      { key: 'accessKeyId', label: tr('AccessKey ID', 'AccessKey ID'), type: 'password', secret: true, visibleWhen: { field: 'provider', notIn: ['aliyun', 'tencent', 'aws', 'gcp', 'azure', 'cloudflare'] } },
      { key: 'accessKeySecret', label: tr('AccessKey Secret', 'AccessKey Secret'), type: 'password', secret: true, visibleWhen: { field: 'provider', notIn: ['aliyun', 'tencent', 'aws', 'gcp', 'azure', 'cloudflare'] } },
      { key: 'consoleUrl', label: tr('控制台地址', 'Console URL'), type: 'url' },
      getNoteField(),
    ],
  },
  {
    id: 'message-broker', categoryId: 'infrastructure', formType: 'database', name: tr('消息队列 / MQTT', 'Message queue / MQTT'),
    description: tr('RabbitMQ、Kafka、RocketMQ 和 MQTT 代理。', 'RabbitMQ, Kafka, RocketMQ, and MQTT brokers.'), keywords: ['rabbitmq', 'kafka', 'rocketmq', 'mqtt', 'message queue', '消息队列'],
    tags: ['RabbitMQ', 'Kafka', 'MQTT'], icon: 'radio-tower', order: 60,
    exportProfile: 'database',
    officialTemplate: { sampleRows: [{ name: 'Production MQTT', brokerType: 'mqtt', host: 'mqtt.example.com', port: 8883, username: 'device', password: 'ChangeMe123!', tlsEnabled: 'true', note: 'IoT broker', environment: 'production', status: 'active', tags: 'mqtt,broker' }] },
    defaultValues: { dbType: 'other', brokerType: 'mqtt', port: 1883, tlsEnabled: 'false' },
    fields: [getCommonNameField(), { key: 'brokerType', label: tr('服务类型', 'Broker type'), type: 'select', required: true, options: [
      { label: 'MQTT', value: 'mqtt' },
      { label: 'RabbitMQ', value: 'rabbitmq' },
      { label: 'Kafka', value: 'kafka' },
      { label: 'RocketMQ', value: 'rocketmq' },
      { label: tr('其他', 'Other'), value: 'other' },
    ] }, { key: 'host', label: tr('服务地址', 'Service URL'), type: 'text', required: true }, { key: 'port', label: tr('端口', 'Port'), type: 'number' }, { key: 'username', label: tr('用户名', 'Username'), type: 'text' }, { key: 'password', label: tr('密码', 'Password'), type: 'password', secret: true }, { key: 'tlsEnabled', label: 'TLS', type: 'select', options: [
      { label: tr('关闭', 'Off'), value: 'false' },
      { label: tr('开启', 'On'), value: 'true' },
    ] }, getNoteField()],
  },
  ]
}
