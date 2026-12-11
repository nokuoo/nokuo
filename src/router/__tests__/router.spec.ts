import { describe, expect, it } from 'vitest'
import router from '../index'

describe('router', () => {
  it('registers console workspace routes', () => {
    const paths = router.getRoutes().map((route) => route.path)

    expect(paths).toContain('/dashboard')
    expect(paths).toContain('/dev-workspace')
    expect(paths).toContain('/dev-workspace/module/:module')
    expect(paths).toContain('/projects')
    expect(paths).toContain('/project-overview')
  })

  it('redirects retired documentation routes back to the workspace', () => {
    const catchAll = router.getRoutes().find((route) => route.path === '/:pathMatch(.*)*')

    expect(catchAll?.redirect).toBe('/dev-workspace')
    expect(router.hasRoute('KnowledgeDocs')).toBe(false)
    expect(router.hasRoute('RecentDocs')).toBe(false)
  })

  it('renders project management and redirects the legacy project overview page', () => {
    const projectsRoute = router.getRoutes().find((route) => route.path === '/projects')
    const overviewRoute = router.getRoutes().find((route) => route.path === '/project-overview')

    expect(projectsRoute?.redirect).toBeUndefined()
    expect(projectsRoute?.name).toBe('Projects')
    expect(overviewRoute?.redirect).toBe('/dev-workspace')
    expect(overviewRoute?.name).toBe('ProjectOverview')
  })
})
