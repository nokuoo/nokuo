import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const distDir = path.join(rootDir, 'dist')
const outDir = path.join(rootDir, 'docs', 'screenshots')

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
}

const shots = [
  { file: 'desktop-dev-workspace.png', scene: 'workspace', lang: 'zh-CN' },
  { file: 'desktop-ai-assistant.png', scene: 'ai', lang: 'zh-CN' },
  { file: 'desktop-paste-result.png', scene: 'paste', lang: 'zh-CN' },
  { file: 'desktop-settings-sync-ready.png', scene: 'settings', lang: 'zh-CN' },
]

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('dist/index.html not found. Run `pnpm build:web` first.')
  process.exit(1)
}

fs.mkdirSync(outDir, { recursive: true })

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0]
  const safePath = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '')
  let filePath = path.join(distDir, safePath === '/' ? 'index.html' : safePath)
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html')
  }
  const ext = path.extname(filePath).toLowerCase()
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' })
  fs.createReadStream(filePath).pipe(res)
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address()

const debugPort = 9222 + Math.floor(Math.random() * 500)
const chrome = spawn(
  'google-chrome',
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    `--remote-debugging-port=${debugPort}`,
    '--window-size=1440,900',
    'about:blank',
  ],
  { stdio: 'pipe' },
)

async function waitForDevTools(portNum) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${portNum}/json/list`)
      const list = await res.json()
      const page = list.find((item) => item.type === 'page' && item.webSocketDebuggerUrl)
      if (page) return page.webSocketDebuggerUrl
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150))
  }
  throw new Error('Timed out waiting for Chrome DevTools')
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl)
    let id = 0
    const pending = new Map()
    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          return new Promise((res, rej) => {
            const msgId = ++id
            pending.set(msgId, { res, rej })
            ws.send(JSON.stringify({ id: msgId, method, params }))
          })
        },
        close() {
          ws.close()
        },
      })
    })
    ws.addEventListener('message', (event) => {
      const data = JSON.parse(String(event.data))
      if (data.id && pending.has(data.id)) {
        const { res, rej } = pending.get(data.id)
        pending.delete(data.id)
        if (data.error) rej(new Error(data.error.message))
        else res(data.result)
      }
    })
    ws.addEventListener('error', reject)
  })
}

try {
  const wsUrl = await waitForDevTools(debugPort)
  const cdp = await createCdpClient(wsUrl)
  await cdp.send('Page.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false,
  })

  for (const shot of shots) {
    const targetUrl = `http://127.0.0.1:${port}/index.html#/dev-workspace-preview?capture=1&lang=${shot.lang}&scene=${shot.scene}`
    console.log(`Capturing ${shot.file} (${shot.scene})...`)
    await cdp.send('Page.navigate', { url: 'about:blank' })
    await new Promise((r) => setTimeout(r, 150))
    await cdp.send('Page.navigate', { url: targetUrl })

    for (let i = 0; i < 50; i++) {
      const check = await cdp.send('Runtime.evaluate', {
        expression: `Boolean(document.querySelector('.workspace-page') && document.body.innerText.trim().length > 40)`,
        returnByValue: true,
      })
      if (check?.result?.value) break
      await new Promise((r) => setTimeout(r, 150))
    }
    await new Promise((r) => setTimeout(r, 600))

    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync(path.join(outDir, shot.file), Buffer.from(data, 'base64'))
  }

  cdp.close()
  console.log('Done capturing README screenshots.')
} finally {
  chrome.kill('SIGTERM')
  server.close()
}
