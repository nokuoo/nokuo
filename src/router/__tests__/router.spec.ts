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
    expect(paths).toContain('/docs/:category')
    expect(paths).toContain('/recent')
    expect(paths).toContain('/favorites')
    expect(paths).toContain('/trash')
  })

  it('keeps the legacy editor route as a knowledge center redirect', () => {
    const editorRoute = router.getRoutes().find((route) => route.path === '/editor')

    expect(editorRoute?.redirect).toBe('/docs/notes')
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
