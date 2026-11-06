import type { ProjectDocumentRelationType, WorkspaceScope } from '@/stores/devWorkspace'

interface ProjectDocumentLinkStore {
  currentWorkspaceScope: WorkspaceScope
  currentProjectId: string | null
  addProjectDocumentLink(payload: {
    projectId: string
    documentId: string
    relationType?: ProjectDocumentRelationType
  }): Promise<unknown>
}

export async function linkDocumentToCurrentProject(store: ProjectDocumentLinkStore, documentId: string) {
  if (store.currentWorkspaceScope !== 'project' || !store.currentProjectId) {
    return false
  }

  await store.addProjectDocumentLink({
    projectId: store.currentProjectId,
    documentId,
    relationType: 'note',
  })
  return true
}
