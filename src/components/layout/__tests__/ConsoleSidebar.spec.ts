import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setAppLocale } from '@/i18n'
import ConsoleSidebar from '../ConsoleSidebar.vue'
import { useDevWorkspaceStore } from '@/stores/devWorkspace'

const hoisted = vi.hoisted(() => ({
  routerPush: vi.fn(),
  route: {
    path: '/docs/notes',
  },
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: hoisted.routerPush,
  }),
  useRoute: () => hoisted.route,
  RouterLink: {
    props: ['to'],
    template: '<a :href="to"><slot /></a>',
  },
}))

describe('ConsoleSidebar', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    setAppLocale('zh-CN')
  })

  it('keeps knowledge center available while project features are disabled without a project', () => {
    const store = useDevWorkspaceStore()
    store.currentWorkspaceScope = 'project'
    store.currentProjectId = null

    const wrapper = mount(ConsoleSidebar, {
      global: {
        plugins: [i18n],
        stubs: {
          AccountMenu: true,
        },
      },
    })

    expect(wrapper.text()).toContain('文档')
    expect(wrapper.text()).toContain('配置')
    expect(wrapper.text()).not.toContain('工作空间')
    expect(wrapper.text()).not.toContain('项目总览')
    expect(wrapper.find('button[title="请先创建或选择项目"]').exists()).toBe(true)
  })

  it('shows workspace scope switcher above dashboard and changes scope', async () => {
    const store = useDevWorkspaceStore()
    store.currentWorkspaceScope = 'project'
    store.currentProjectId = 'project-1'
    store.workspaceData = {
      schemaVersion: 3,
      projects: [{
        id: 'project-1',
        name: '默认项目',
        affiliation: '',
        projectType: 'internal',
        tags: [],
        description: '',
        archived: false,
        createdAt: 1,
        updatedAt: 1,
      }],
      personalItems: [],
      projectItems: { 'project-1': [] },
      projectDocumentLinks: [],
      customTemplates: [],
    }

    const wrapper = mount(ConsoleSidebar, {
      props: { collapsed: false },
      global: {
        plugins: [i18n],
        stubs: { AccountMenu: true },
      },
    })

    expect(wrapper.text()).toContain('项目空间')
    expect(wrapper.text()).toContain('个人空间')

    await wrapper.get('button[title="切换到个人空间"]').trigger('click')
    await flushPromises()

    expect(store.currentWorkspaceScope).toBe('personal')
    expect(hoisted.routerPush).toHaveBeenCalledWith('/dev-workspace')
  })

  it('allows switching back to project scope when a new user has no projects yet', async () => {
    const store = useDevWorkspaceStore()
    store.currentWorkspaceScope = 'personal'
    store.currentProjectId = null
    store.workspaceData = {
      schemaVersion: 3,
      projects: [],
      personalItems: [],
      projectItems: {},
      projectDocumentLinks: [],
      customTemplates: [],
    }

    const wrapper = mount(ConsoleSidebar, {
      props: { collapsed: false },
      global: {
        plugins: [i18n],
        stubs: { AccountMenu: true },
      },
    })

    await wrapper.get('button[title="切换到项目空间"]').trigger('click')
    await flushPromises()

    expect(store.currentWorkspaceScope).toBe('project')
    expect(store.currentProjectId).toBeNull()
    expect(hoisted.routerPush).toHaveBeenCalledWith('/dev-workspace')
  })

  it('shows current project below scope switcher and opens project menu on the right', async () => {
    const store = useDevWorkspaceStore()
    store.currentWorkspaceScope = 'project'
    store.currentProjectId = 'project-1'
    store.meta = {
      projects: [
        {
          id: 'project-1',
          name: '默认项目',
          affiliation: '',
          projectType: 'internal',
          tags: [],
          description: '',
          archived: false,
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'project-2',
          name: '客户项目',
          affiliation: '',
          projectType: 'client',
          tags: [],
          description: '',
          archived: false,
          createdAt: 2,
          updatedAt: 2,
        },
      ],
      recentProjectIds: ['project-1', 'project-2'],
    }
    store.workspaceData = {
      schemaVersion: 3,
      projects: [],
      personalItems: [],
      projectItems: { 'project-1': [], 'project-2': [] },
      projectDocumentLinks: [],
      customTemplates: [],
    }

    const wrapper = mount(ConsoleSidebar, {
      props: { collapsed: false },
      global: {
        plugins: [i18n],
        stubs: {
          AccountMenu: true,
          ProjectSwitcherPanel: {
            template: '<div class="project-switcher-panel-stub">项目菜单</div>',
          },
        },
      },
    })

    expect(wrapper.find('.sidebar-project-switcher__trigger').text()).toContain('默认项目')
    expect(document.body.querySelector('.project-switcher-panel-stub')).toBeNull()

    await wrapper.get('button[title="切换项目"]').trigger('click')
    await nextTick()

    expect(document.body.querySelector('.project-switcher-panel-stub')).not.toBeNull()
    expect(document.body.querySelector('.project-switcher-panel-stub')?.textContent).toBe('项目菜单')
  })

  it('keeps personal config entries enabled in personal workspace scope', () => {
    const store = useDevWorkspaceStore()
    store.currentWorkspaceScope = 'personal'
    store.currentProjectId = 'project-1'
    store.workspaceData = {
      schemaVersion: 3,
      projects: [],
      personalItems: [{
        id: 'api-1',
        name: 'OpenAI',
        type: 'apikey',
        templateId: 'access-credential',
        categoryId: 'credentials',
        environment: 'production',
        status: 'active',
        tags: [],
        fields: {
          provider: 'openai',
          key: 'sk-test',
          secret: '',
          endpoint: '',
          note: '',
        },
        workspaceId: 'personal',
        projectId: null,
        createdAt: 1,
        updatedAt: 1,
      }],
      projectItems: {},
      projectDocumentLinks: [],
      customTemplates: [],
    }

    const wrapper = mount(ConsoleSidebar, {
      global: {
        plugins: [i18n],
        stubs: {
          AccountMenu: true,
        },
      },
    })

    expect(wrapper.text()).toContain('API Keys')
    expect(wrapper.text()).not.toContain('AI 配置')
    expect(wrapper.text()).not.toContain('数据库')
    expect(wrapper.find('button[title="API Keys"]').attributes('disabled')).toBeUndefined()
  })

  it('shows empty project modules so the first config can be created', () => {
    const store = useDevWorkspaceStore()
    store.currentWorkspaceScope = 'project'
    store.currentProjectId = 'project-1'
    store.workspaceData = {
      schemaVersion: 3,
      projects: [],
      personalItems: [],
      projectItems: { 'project-1': [] },
      projectDocumentLinks: [],
      customTemplates: [],
    }

    const wrapper = mount(ConsoleSidebar, {
      props: { collapsed: false },
      global: {
        plugins: [i18n],
        stubs: { AccountMenu: true },
      },
    })

    expect(wrapper.text()).toContain('数据库')
    expect(wrapper.text()).toContain('服务器')
    expect(wrapper.text()).toContain('API Keys')
  })

  it('shows config counts on the right and hides zero counts', () => {
    const store = useDevWorkspaceStore()
    store.currentWorkspaceScope = 'project'
    store.currentProjectId = 'project-1'
    store.workspaceData = {
      schemaVersion: 3,
      projects: [],
      personalItems: [],
      projectItems: {
        'project-1': [
          {
            id: 'db-1',
            name: 'Primary DB',
            type: 'database',
            templateId: 'database',
            categoryId: 'infrastructure',
            environment: 'production',
            status: 'active',
            tags: [],
            fields: {},
            workspaceId: 'project:project-1',
            projectId: 'project-1',
            createdAt: 1,
            updatedAt: 1,
          },
          {
            id: 'db-2',
            name: 'Replica DB',
            type: 'database',
            templateId: 'database',
            categoryId: 'infrastructure',
            environment: 'production',
            status: 'active',
            tags: [],
            fields: {},
            workspaceId: 'project:project-1',
            projectId: 'project-1',
            createdAt: 1,
            updatedAt: 1,
          },
          {
            id: 'server-1',
            name: 'API Server',
            type: 'server',
            templateId: 'server',
            categoryId: 'infrastructure',
            environment: 'production',
            status: 'active',
            tags: [],
            fields: {},
            workspaceId: 'project:project-1',
            projectId: 'project-1',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
      projectDocumentLinks: [],
      customTemplates: [],
    }

    const wrapper = mount(ConsoleSidebar, {
      props: { collapsed: false },
      global: {
        plugins: [i18n],
        stubs: { AccountMenu: true },
      },
    })

    expect(wrapper.findAll('.sidebar-count-badge').map((badge) => badge.text())).toEqual(['3', '2', '1'])
    expect(wrapper.find('button[title="API Keys"] .sidebar-count-badge').exists()).toBe(false)
  })

  it('emits lock-vault from the exposed footer lock button', async () => {
    const wrapper = mount(ConsoleSidebar, {
      global: {
        plugins: [i18n],
        stubs: {
          AccountMenu: true,
        },
      },
    })

    const lockButton = wrapper.get('button.sidebar-lock-button')
    expect(lockButton.attributes('title')).toBe('锁定 Vault')

    await lockButton.trigger('click')

    expect(wrapper.emitted('lock-vault')).toHaveLength(1)
  })

  it('updates visible labels when locale switches without remounting', async () => {
    const store = useDevWorkspaceStore()
    store.currentWorkspaceScope = 'project'
    store.currentProjectId = 'project-1'
    store.workspaceData = {
      schemaVersion: 3,
      projects: [],
      personalItems: [],
      projectItems: { 'project-1': [] },
      projectDocumentLinks: [],
      customTemplates: [],
    }

    const wrapper = mount(ConsoleSidebar, {
      props: { collapsed: false },
      global: {
        plugins: [i18n],
        stubs: { AccountMenu: true },
      },
    })

    expect(wrapper.text()).toContain('数据库')

    setAppLocale('en-US')
    await nextTick()

    expect(wrapper.text()).toContain('Database')
    expect(wrapper.text()).toContain('Configs')
    expect(wrapper.text()).toContain('Knowledge center')
    expect(wrapper.text()).not.toContain('Workspace')
    expect(wrapper.text()).not.toContain('Project overview')
  })
})
