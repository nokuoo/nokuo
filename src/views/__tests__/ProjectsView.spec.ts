import { mount, flushPromises } from '@vue/test-utils'
import { reactive, nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProjectsView from '../ProjectsView.vue'

const updateProject = vi.fn(async (projectId: string, updates: Record<string, string>) => {
  const project = store.projects.find((item) => item.id === projectId)
  if (!project) return
  Object.assign(project, updates)
})
const deleteProject = vi.fn(async (projectId: string) => {
  const index = store.projects.findIndex((item) => item.id === projectId)
  if (index >= 0) store.projects.splice(index, 1)
})
const deleteProjectDocumentLink = vi.fn(async (linkId: string) => {
  store.documentLinks = store.documentLinks.filter((link) => link.id !== linkId)
})
const setCurrentProjectModule = vi.fn()
const routerPush = vi.fn()

const addProject = vi.fn(async (projectId: string, name: string, options: { affiliation?: string; description?: string }) => {
  const project = {
    id: projectId,
    name,
    affiliation: options.affiliation || '',
    projectType: 'personal',
    tags: [],
    description: options.description || '',
    archived: false,
    createdAt: 3,
    updatedAt: 3,
  }
  store.projects.push(project)
  return project
})

const setCurrentProject = vi.fn(async (projectId: string) => {
  store.currentProjectId = projectId
})

const store = reactive({
  projects: [
    {
      id: 'project-1',
      name: '默认项目',
      affiliation: '团队 A',
      projectType: 'client',
      tags: ['alpha', 'beta'],
      description: '第一个项目',
      archived: false,
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'project-2',
      name: '测试项目',
      affiliation: '',
      projectType: 'internal',
      tags: ['gamma'],
      description: '第二个项目',
      archived: true,
      createdAt: 2,
      updatedAt: 2,
    },
  ],
  workspaceData: {
    projectItems: {
      'project-1': [{ id: 'item-1', type: 'database', fields: { password: 'secret' } }],
      'project-2': [],
    },
  },
  documentLinks: [
    { id: 'link-1', projectId: 'project-1', documentId: 'doc-1', relationType: 'spec' },
    { id: 'link-2', projectId: 'project-1', documentId: 'doc-2', relationType: 'note' },
  ],
  currentProjectId: 'project-1',
  getProjectDocumentLinks: vi.fn((projectId: string) => (
    store.documentLinks.filter((link) => link.projectId === projectId)
  )),
  addProject,
  setCurrentProject,
  setCurrentProjectModule,
  updateProject,
  deleteProject,
  deleteProjectDocumentLink,
}) as any

vi.mock('@/stores/devWorkspace', () => ({
  useDevWorkspaceStore: () => store,
}))

vi.mock('@/stores/files', () => ({
  useFilesStore: () => ({
    getNodeById: (id: string) => ({
      id,
      name: id === 'doc-1' ? '部署说明' : '会议纪要',
      type: 'file',
      deletedAt: null,
    }),
    setCurrentFile: vi.fn(),
  }),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: routerPush,
  }),
}))

vi.mock('@/components/features/dev-workspace/devWorkspaceSchema', () => ({
  getProjectModuleLabels: () => ({
    database: '数据库',
    server: '服务器',
  }),
  hasSecretContent: (item: any) => Boolean(item.fields?.password),
}))

vi.mock('@/services/confirm-dialog-service', () => ({
  confirmDialogService: {
    confirm: vi.fn(async () => true),
  },
}))

vi.mock('@/services/notification-service', () => ({
  notificationService: {
    success: vi.fn(),
  },
}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, number | string>) => {
      const messages: Record<string, string> = {
        'devWorkspace.projectsPage.title': '项目',
        'devWorkspace.projectsPage.searchPlaceholder': '搜索项目名称、归属、描述或标签',
        'devWorkspace.projectsPage.count': `${params?.count ?? 0} 个项目`,
        'devWorkspace.projectsPage.searching': '当前仅显示匹配结果',
        'devWorkspace.projectsPage.empty': '暂无项目',
        'devWorkspace.projectsPage.noMatch': '没有匹配的项目',
        'devWorkspace.projectsPage.addProject': '添加项目',
        'devWorkspace.projectManager.projectTypes.personal': '个人研发',
        'devWorkspace.projectManager.projectTypes.client': '客户项目',
        'devWorkspace.projectManager.projectTypes.learning': '学习项目',
        'devWorkspace.projectManager.projectTypes.internal': '内部工具',
        'devWorkspace.projectManager.projectTypes.opensource': '开源项目',
        'devWorkspace.projectManager.projectTypes.other': '其他',
        'devWorkspace.projectManager.projectTypes.uncategorized': '未分类',
        'devWorkspace.projectManager.projectDescriptionPlaceholder': '暂无项目描述',
        'devWorkspace.projectManager.list.projectStats': `${params?.configCount ?? 0} 配置 · ${params?.docCount ?? 0} 文档`,
        'devWorkspace.projectManager.switcher.archived': '已归档',
        'devWorkspace.projectManager.switcher.current': '当前',
        'devWorkspace.projectManager.stats.configs': '配置总数',
        'devWorkspace.projectManager.stats.relatedDocs': '关联文档',
        'devWorkspace.projectManager.stats.secrets': '敏感配置',
        'devWorkspace.projectManager.stats.projectType': '项目类型',
        'devWorkspace.projectManager.panels.quickActions': '快捷操作',
        'devWorkspace.projectManager.panels.relatedDocs': '关联文档',
        'devWorkspace.projectManager.panels.manage': '管理',
        'devWorkspace.projectManager.buttons.configOverview': '配置总览',
        'devWorkspace.projectManager.buttons.knowledgeCenter': '知识中心',
        'devWorkspace.projectManager.buttons.unlink': '取消关联',
        'devWorkspace.projectManager.empty.projectNoConfigs': '暂无配置，去添加',
        'devWorkspace.projectManager.empty.noRelatedDocs': '还没有关联文档。',
        'devWorkspace.projectManager.empty.selectProject': '选择项目查看详情',
        'devWorkspace.projectManager.relations.spec': '需求 / 规格',
        'devWorkspace.projectManager.relations.note': '项目笔记',
        'devWorkspace.projectManager.relations.projectLinked': '项目关联',
        'devWorkspace.projectManager.modules.database': '数据库',
        'devWorkspace.projectManager.modules.server': '服务器',
        'devWorkspace.projectManager.actions.restore': '恢复',
        'devWorkspace.projectManager.actions.archive': '归档',
        'devWorkspace.projectManager.actions.delete': '删除',
        'devWorkspace.projectManager.notifications.projectRestored': '已恢复',
        'devWorkspace.projectManager.notifications.projectArchived': '已归档',
        'devWorkspace.projectManager.notifications.projectDeleted': '项目已删除',
        'devWorkspace.projectManager.confirm.deleteProjectTitle': '删除项目',
        'devWorkspace.projectManager.confirm.deleteProjectMessage': `确认删除项目“${params?.name ?? ''}”吗？`,
        'common.edit': '编辑',
        'common.cancel': '取消',
      }
      return messages[key] || key
    },
  }),
}))

describe('ProjectsView', () => {
  beforeEach(() => {
    store.projects[0].name = '默认项目'
    store.projects[0].affiliation = '团队 A'
    store.projects[0].projectType = 'client'
    store.projects[0].tags = ['alpha', 'beta']
    store.projects[0].description = '第一个项目'
    store.projects[0].archived = false
    store.projects[1].name = '测试项目'
    store.projects[1].affiliation = ''
    store.projects[1].projectType = 'internal'
    store.projects[1].tags = ['gamma']
    store.projects[1].description = '第二个项目'
    store.projects[1].archived = true
    store.projects.splice(2)
    store.documentLinks = [
      { id: 'link-1', projectId: 'project-1', documentId: 'doc-1', relationType: 'spec' },
      { id: 'link-2', projectId: 'project-1', documentId: 'doc-2', relationType: 'note' },
    ]
    store.currentProjectId = 'project-1'
    addProject.mockClear()
    setCurrentProject.mockClear()
    setCurrentProjectModule.mockClear()
    updateProject.mockClear()
    deleteProject.mockClear()
    deleteProjectDocumentLink.mockClear()
    routerPush.mockClear()
    store.getProjectDocumentLinks.mockClear()
  })

  it('renders projects as cards and filters by query', async () => {
    const wrapper = mount(ProjectsView, {
      global: {
        stubs: {
          AppEmptyState: {
            template: '<div class="empty-state-stub"><slot /></div>',
          },
          CreateWorkspaceEntryModal: {
            props: ['modelValue', 'initialName', 'initialAffiliation', 'initialDescription'],
            template: '<div v-if="modelValue" class="edit-modal-stub">{{ initialName }}|{{ initialAffiliation }}|{{ initialDescription }}</div>',
          },
        },
      },
    })

    expect(wrapper.text()).toContain('默认项目')
    expect(wrapper.text()).toContain('测试项目')
    expect(wrapper.text()).toContain('2 个项目')
    expect(wrapper.text()).toContain('部署说明')
    expect(wrapper.text()).toContain('需求 / 规格')

    await wrapper.get('input').setValue('团队')
    await nextTick()

    expect(wrapper.text()).toContain('默认项目')
    expect(wrapper.text()).not.toContain('测试项目')
    expect(wrapper.text()).toContain('当前仅显示匹配结果')
  })

  it('opens edit dialog from a card and saves rename', async () => {
    const wrapper = mount(ProjectsView, {
      global: {
        stubs: {
          AppEmptyState: true,
          CreateWorkspaceEntryModal: {
            props: ['modelValue', 'initialName', 'initialAffiliation', 'initialDescription'],
            emits: ['rename-project', 'update:modelValue'],
            template: `
              <div v-if="modelValue" class="edit-modal-stub">
                <span class="edit-name">{{ initialName }}</span>
                <span class="edit-affiliation">{{ initialAffiliation }}</span>
                <span class="edit-description">{{ initialDescription }}</span>
                <button type="button" class="edit-submit" @click="$emit('rename-project', { name: '重命名后项目', affiliation: '新团队', description: '更新后的简介' })">
                  save
                </button>
              </div>
            `,
          },
        },
      },
    })

    await wrapper.get('.project-card__edit').trigger('click')
    await nextTick()

    expect(wrapper.find('.edit-modal-stub').exists()).toBe(true)
    expect(wrapper.find('.edit-name').text()).toBe('默认项目')
    expect(wrapper.find('.edit-affiliation').text()).toBe('团队 A')
    expect(wrapper.find('.edit-description').text()).toBe('第一个项目')

    await wrapper.get('.edit-submit').trigger('click')
    await flushPromises()

    expect(updateProject).toHaveBeenCalledWith('project-1', {
      name: '重命名后项目',
      affiliation: '新团队',
      description: '更新后的简介',
    })
    expect(store.projects[0].name).toBe('重命名后项目')
  })

  it('opens create dialog from add button and creates a project', async () => {
    const wrapper = mount(ProjectsView, {
      global: {
        stubs: {
          AppEmptyState: true,
          CreateWorkspaceEntryModal: {
            props: ['modelValue', 'mode', 'initialDescription'],
            emits: ['create-project', 'update:modelValue'],
            template: `
              <div v-if="modelValue" class="entry-modal-stub">
                <span class="entry-mode">{{ mode }}</span>
                <button type="button" class="create-submit" @click="$emit('create-project', { name: '新项目', affiliation: '新团队', description: '新简介' })">
                  create
                </button>
              </div>
            `,
          },
        },
      },
    })

    await wrapper.get('button').trigger('click')
    await nextTick()

    expect(wrapper.find('.entry-mode').text()).toBe('project')

    await wrapper.get('.create-submit').trigger('click')
    await flushPromises()

    expect(addProject).toHaveBeenCalledWith(expect.any(String), '新项目', { affiliation: '新团队', description: '新简介' })
    expect(setCurrentProject).toHaveBeenCalledWith(expect.any(String))
  })

  it('opens project workspace and unlinks related docs from the detail panel', async () => {
    const wrapper = mount(ProjectsView, {
      global: {
        stubs: {
          AppEmptyState: true,
          CreateWorkspaceEntryModal: true,
        },
      },
    })

    await wrapper.get('.project-module-chip').trigger('click')
    await flushPromises()

    expect(setCurrentProject).toHaveBeenCalledWith('project-1')
    expect(setCurrentProjectModule).toHaveBeenCalledWith('database')
    expect(routerPush).toHaveBeenCalledWith('/dev-workspace/module/database')

    await wrapper.get('.project-doc-unlink').trigger('click')
    await flushPromises()

    expect(deleteProjectDocumentLink).toHaveBeenCalledWith('link-1')
  })
})
