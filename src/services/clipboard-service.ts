export const clipboardService = {
  async writeText(text: string) {
    await navigator.clipboard.writeText(text)
  },

  async readText() {
    return await navigator.clipboard.readText()
  },

  async writeHtml(html: string, text: string) {
    const clipboardItem = new ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([text], { type: 'text/plain' }),
    })

    await navigator.clipboard.write([clipboardItem])
  },
}
