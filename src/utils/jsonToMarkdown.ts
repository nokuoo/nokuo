import { type JSONContent } from '@tiptap/core'

/**
 * Convert Tiptap JSON content to Markdown
 */
export function jsonToMarkdown(json: JSONContent | string): string {
    // Parse JSON if it's a string
    let content: JSONContent
    if (typeof json === 'string') {
        try {
            content = JSON.parse(json)
        } catch {
            // If it's not valid JSON, return as-is (might already be Markdown)
            return json
        }
    } else {
        content = json
    }

    if (!content || !content.content) {
        return ''
    }

    return processNodes(content.content)
}

function processNodes(nodes: JSONContent[]): string {
    return nodes.map(node => processNode(node)).join('\n\n')
}

function processNode(node: JSONContent): string {
    if (!node) return ''

    const text = getTextContent(node)

    switch (node.type) {
        case 'doc':
            return processNodes(node.content || [])

        case 'paragraph':
            return text || ''

        case 'heading':
            const level = node.attrs?.level || 1
            const prefix = '#'.repeat(level)
            return `${prefix} ${text}`

        case 'bulletList':
            return processList(node.content || [], '- ')

        case 'orderedList':
            return processList(node.content || [], '', true)

        case 'taskList':
            return processTaskList(node.content || [])

        case 'blockquote':
            const quoteContent = processNodes(node.content || [])
            return quoteContent.split('\n').map(line => `> ${line}`).join('\n')

        case 'codeBlock':
            const lang = node.attrs?.language || ''
            const code = getCodeContent(node)
            return `\`\`\`${lang}\n${code}\n\`\`\``

        case 'horizontalRule':
            return '---'

        case 'image':
            const src = node.attrs?.src || ''
            const alt = node.attrs?.alt || ''
            const title = node.attrs?.title ? ` "${node.attrs?.title}"` : ''
            return `![${alt}](${src}${title})`

        case 'table':
            return processTable(node)

        case 'hardBreak':
            return ''

        case 'callout':
            const icon = node.attrs?.icon || '💡'
            const calloutContent = processNodes(node.content || [])
            return `> ${icon} ${calloutContent}`

        default:
            // For unknown types, try to extract text
            return text
    }
}

function getTextContent(node: JSONContent): string {
    if (node.text) {
        let text = node.text

        // Apply marks
        if (node.marks) {
            for (const mark of node.marks) {
                switch (mark.type) {
                    case 'bold':
                        text = `**${text}**`
                        break
                    case 'italic':
                        text = `*${text}*`
                        break
                    case 'code':
                        text = `\`${text}\``
                        break
                    case 'strike':
                        text = `~~${text}~~`
                        break
                    case 'link':
                        const href = mark.attrs?.href || ''
                        text = `[${text}](${href})`
                        break
                }
            }
        }

        return text
    }

    if (node.content) {
        return node.content.map(child => getTextContent(child)).join('')
    }

    return ''
}

function getCodeContent(node: JSONContent): string {
    if (node.content) {
        return node.content.map(child => child.text || '').join('\n')
    }
    return ''
}

function processList(items: JSONContent[], prefix: string, ordered = false): string {
    return items.map((item, index) => {
        const itemPrefix = ordered ? `${index + 1}. ` : prefix
        const content = processNodes(item.content || [])
        // Handle nested lists
        const lines = content.split('\n')
        const firstLine = `${itemPrefix}${lines[0]}`
        const restLines = lines.slice(1).map(line => `   ${line}`)
        return [firstLine, ...restLines].join('\n')
    }).join('\n')
}

function processTaskList(items: JSONContent[]): string {
    return items.map(item => {
        const checked = item.attrs?.checked ? '[x]' : '[ ]'
        const content = processNodes(item.content || [])
        return `${checked} ${content}`
    }).join('\n')
}

function processTable(node: JSONContent): string {
    const rows = node.content || []
    if (rows.length === 0) return ''

    const processedRows = rows.map(row => {
        const cells = row.content || []
        return cells.map(cell => {
            return getTextContent(cell).replace(/\|/g, '\\|')
        })
    })

    if (processedRows.length === 0) return ''

    // Header row
    const header = `| ${processedRows[0].join(' | ')} |`

    // Separator
    const separator = `| ${processedRows[0].map(() => '---').join(' | ')} |`

    // Data rows
    const dataRows = processedRows.slice(1).map(row => {
        return `| ${row.join(' | ')} |`
    })

    return [header, separator, ...dataRows].join('\n')
}
