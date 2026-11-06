/// <reference types="vite/client" />
import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { useVaultStore } from '../stores/vault'
import { criticalOperationService } from '@/services/critical-operation-service'
import { createLogger } from '@/services/logger-service'

const logger = createLogger('Router')

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/welcome'
  },
  {
    path: '/welcome',
    name: 'Welcome',
    component: () => import('../views/Welcome.vue')
  },
  {
    path: '/create-vault',
    name: 'CreateVault',
    component: () => import('../views/CreateVault.vue')
  },
  {
    path: '/restore-vault',
    name: 'RestoreVault',
    component: () => import('../views/RestoreVault.vue')
  },
  {
    path: '/unlock-vault',
    name: 'UnlockVault',
    component: () => import('../views/UnlockVault.vue')
  },
  {
    path: '/editor',
    redirect: '/docs/notes',
  },
  {
    path: '/',
    component: () => import('../components/layout/ConsoleShell.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('../views/Dashboard.vue'),
      },
      {
        path: 'dev-workspace',
        name: 'DevWorkspace',
        component: () => import('../views/DevWorkspaceView.vue'),
      },
      {
        path: 'dev-workspace/module/:module',
        name: 'DevWorkspaceModule',
        component: () => import('../views/DevWorkspaceView.vue'),
      },
      {
        path: 'projects',
        name: 'Projects',
        component: () => import('../views/ProjectsView.vue'),
      },
      {
        path: 'project-overview',
        name: 'ProjectOverview',
        redirect: '/dev-workspace',
      },
      {
        path: 'docs/:category',
        name: 'KnowledgeDocs',
        component: () => import('../views/Editor.vue'),
      },
      {
        path: 'recent',
        name: 'RecentDocs',
        component: () => import('../views/Editor.vue'),
      },
      {
        path: 'favorites',
        name: 'FavoriteDocs',
        component: () => import('../views/Editor.vue'),
      },
      {
        path: 'trash',
        name: 'TrashDocs',
        component: () => import('../views/Editor.vue'),
      },
      {
        path: 'settings',
        redirect: '/dashboard',
      },
    ],
  },
  {
    path: '/account',
    name: 'Account',
    component: () => import('../views/Account.vue')
  },

  {
    path: '/table-v3-demo',
    name: 'TableV3Demo',
    component: () => import('../components/editor/extensions/table-v3/TableV3Demo.vue')
  },

]

if (import.meta.env.DEV) {
  routes.push({
    path: '/dev-workspace-preview',
    component: () => import('../components/layout/ConsoleShell.vue'),
    children: [{
      path: '',
      name: 'DevWorkspacePreview',
      component: () => import('../views/DevWorkspacePreview.vue'),
    }],
  })
}

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

// 路由守卫
router.beforeEach(async (to, from, next) => {
  const vaultStore = useVaultStore()
  await vaultStore.init()

  if (criticalOperationService.isActive.value && to.path !== from.path) {
    logger.warn(`Blocked navigation during critical operation: ${from.path} -> ${to.path}`)
    next(false)
    return
  }

  const hasVault = !!vaultStore.state.vaultRoot
  const isUnlocked = vaultStore.state.isUnlocked

  logger.info(`Navigation: ${from.path} -> ${to.path} | hasVault: ${hasVault} | isUnlocked: ${isUnlocked}`)

  // 1. Accessing Protected Route
  if (to.meta.requiresAuth) {
    if (!hasVault) {
      logger.info('Protected route without vault, redirecting to /welcome')
      next('/welcome')
    } else if (!isUnlocked) {
      logger.info('Protected route while locked, redirecting to /unlock-vault')
      next('/unlock-vault')
    } else {
      next()
    }
    return
  }

  // 2. Accessing Public Routes while Logged In
  if (hasVault && isUnlocked) {
    if (to.path === '/welcome' || to.path === '/unlock-vault') {
      logger.info('Already unlocked, redirecting to /dashboard')
      next('/dashboard')
      return
    }
  }

  // 3. Accessing Welcome while Vault Exists (Locked)
  if (hasVault && !isUnlocked && to.path === '/welcome') {
     logger.info('Vault exists, redirecting to /unlock-vault')
     next('/unlock-vault')
     return
  }

  // 4. Accessing Unlock while No Vault
  if (!hasVault && to.path === '/unlock-vault') {
     logger.info('No vault, redirecting to /welcome')
     next('/welcome')
     return
  }

  next()
})

export default router
