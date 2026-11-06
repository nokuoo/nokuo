import { describe, expect, it, vi } from 'vitest'
import { linkDocumentToCurrentProject } from '../project-document-linking'

describe('project document linking', () => {
  it('automatically links a new document in project scope', async () => {
    const addProjectDocumentLink = vi.fn(async () => undefined)

    const linked = await linkDocumentToCurrentProject({
      currentWorkspaceScope: 'project',
      currentProjectId: 'project-1',
      addProjectDocumentLink,
    }, 'doc-1')

    expect(linked).toBe(true)
    expect(addProjectDocumentLink).toHaveBeenCalledWith({
      projectId: 'project-1',
      documentId: 'doc-1',
      relationType: 'note',
    })
  })

  it('does not link documents created outside a selected project scope', async () => {
    const addProjectDocumentLink = vi.fn(async () => undefined)

    expect(await linkDocumentToCurrentProject({
      currentWorkspaceScope: 'personal',
      currentProjectId: 'project-1',
      addProjectDocumentLink,
    }, 'doc-1')).toBe(false)
    expect(await linkDocumentToCurrentProject({
      currentWorkspaceScope: 'project',
      currentProjectId: null,
      addProjectDocumentLink,
    }, 'doc-2')).toBe(false)
    expect(addProjectDocumentLink).not.toHaveBeenCalled()
  })
})
