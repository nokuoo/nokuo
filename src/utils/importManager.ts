import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import { generateJSON } from '@tiptap/html'
import { getNokuoExtensions } from '@nokuo/editor'
import { type JSONContent } from '@tiptap/core'

export interface ImportStats {
  processed: number
  unsupported: Set<string>
  images: number
  toggles: number
  databases: number
  errors: number
}

class ImportManager {
  private md: MarkdownIt

  constructor() {
    this.md = new MarkdownIt({
      html: false,
      breaks: true,
      linkify: true
    }).use(taskLists, {
      enabled: true,
      label: true,
      labelAfter: true
    })
  }

  public normalize(rawContent: string, stats: ImportStats): string {
    try {
      // 1. Scan stats
      this.scanStats(rawContent, stats)

      // 2. Parse to HTML
      let html = this.md.render(rawContent)

      // 3. Process HTML (Downgrade strategies & Mapping)
      // We use DOMParser to manipulate the structure
      html = this.processHTML(html, stats)

      // 4. Convert to Tiptap JSON
      // This ensures the content is 100% compatible with the editor
      const json = generateJSON(html, getNokuoExtensions())

      // 5. Return JSON string
      return JSON.stringify(json)
    } catch (e) {
      console.error('Import conversion error:', e)
      stats.errors++
      // Fallback: Return raw content wrapped in a basic JSON doc structure or just raw string
      // TiptapEditor tries to parse JSON, if fails, it treats as Markdown.
      // So returning raw string is a safe fallback.
      return rawContent
    }
  }

  private scanStats(content: string, stats: ImportStats) {
      const imgCount = (content.match(/!\[.*?\]\(.*?\)/g) || []).length + 
                       (content.match(/<img.*?>/g) || []).length
      stats.images += imgCount

      if (content.includes('<details>')) stats.toggles++
      if (content.includes('notion-collection')) stats.databases++
  }

  private processHTML(html: string, stats: ImportStats): string {
    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')
    const body = doc.body

    // 1. Toggle Block (<details>) -> Heading + Content
    const details = body.querySelectorAll('details')
    details.forEach(detail => {
      const summary = detail.querySelector('summary')
      const summaryText = summary?.textContent?.trim() || 'Toggle'
      
      // Remove summary from detail content to avoid duplication if it's part of innerHTML
      if (summary) summary.remove()
      
      const contentDiv = doc.createElement('div')
      
      // Create Heading
      const heading = doc.createElement('h3')
      heading.textContent = summaryText
      
      // Create Content Container
      // We wrap content in a div or just append children after heading
      // detail.innerHTML now contains the rest of the content
      
      // Replace <details> with H3 + Content
      // Since we can't easily flatten into the parent list if it's nested,
      // we'll just replace the node.
      
      // Create a fragment to hold the new structure
      const frag = doc.createDocumentFragment()
      frag.appendChild(heading)
      
      // Move all children of detail to fragment
      while (detail.firstChild) {
        frag.appendChild(detail.firstChild)
      }
      
      detail.parentNode?.replaceChild(frag, detail)
    })

    // 2. Notion Callout (<div class="callout">) -> Blockquote
    // Select divs that look like callouts
    const callouts = body.querySelectorAll('.callout, .notion-callout')
    callouts.forEach(callout => {
      const quote = doc.createElement('blockquote')
      
      // Try to find icon
      const icon = callout.querySelector('.notion-callout-icon, .icon')
      const iconText = icon?.textContent || '💡'
      if (icon) icon.remove()
      
      // Create a paragraph for the content with icon
      const p = doc.createElement('p')
      p.innerHTML = `${iconText} ${callout.innerHTML}`
      
      quote.appendChild(p)
      callout.parentNode?.replaceChild(quote, callout)
    })

    // 3. Database / Collection -> Code Block or Text
    const databases = body.querySelectorAll('.notion-collection, .notion-collection-view')
    databases.forEach(db => {
       const pre = doc.createElement('pre')
       const code = doc.createElement('code')
       code.textContent = `[Database View: ${db.textContent?.trim()?.slice(0, 50)}...]`
       pre.appendChild(code)
       db.parentNode?.replaceChild(pre, db)
    })

    return body.innerHTML
  }
}

export const importManager = new ImportManager()
