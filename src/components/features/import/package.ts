import type { DevWorkspaceData, MetaData } from '@/stores/devWorkspace'

export const DEV_WORKSPACE_PACKAGE_KIND = 'dev-workspace-package'
export const DEV_WORKSPACE_PACKAGE_FILE_NAME = 'dev-workspace-package.json'

export interface DevWorkspacePackage {
  kind: typeof DEV_WORKSPACE_PACKAGE_KIND
  exportedAt: number
  meta: MetaData
  workspaceData: DevWorkspaceData
}

export function summarizeDevWorkspacePackage(raw: unknown) {
  const data = raw && typeof raw === 'object' ? raw as Partial<DevWorkspacePackage> & Record<string, any> : {}
  const workspaceData = data.workspaceData
  const projects = Array.isArray(workspaceData?.projects)
    ? workspaceData.projects
    : []
  const projectCount = projects.length
  const itemCount = workspaceData
    ? Object.values(workspaceData.projectItems || {}).reduce((count, items) => count + (Array.isArray(items) ? items.length : 0), 0)
      + (Array.isArray(workspaceData.personalItems) ? workspaceData.personalItems.length : 0)
    : 0

  return {
    projectCount,
    itemCount,
  }
}
