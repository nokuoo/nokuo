import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const packageJson = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as {
    version?: string
  }
  const resolvedAppVersion = mode === 'production'
    ? packageJson.version?.trim() || 'dev'
    : 'dev'

  const getPackageName = (id: string) => {
    const normalized = id.split('node_modules/').pop()
    if (!normalized) return null

    const parts = normalized.split('/')
    if (parts[0].startsWith('@') && parts[1]) {
      return `${parts[0]}-${parts[1]}`
    }

    return parts[0]
  }

  const manualChunks = (id: string) => {
    if (!id.includes('node_modules')) return undefined

    if (id.includes('@aws-sdk') || id.includes('@smithy') || id.includes('@aws-crypto')) return 'vendor-aws'
    if (id.includes('katex')) return 'vendor-katex'
    if (id.includes('highlight.js')) return 'vendor-highlight'
    if (id.includes('markdown-it')) return 'vendor-markdown'
    if (id.includes('cropperjs')) return 'vendor-media'
    if (id.includes('yjs') || id.includes('y-protocols')) return 'vendor-collab'
    if (id.includes('@tiptap')) return 'vendor-tiptap'
    if (id.includes('prosemirror')) return 'vendor-prosemirror'
    if (id.includes('lowlight')) return 'vendor-lowlight'
    if (id.includes('@floating-ui') || id.includes('tippy.js')) return 'vendor-editor-ui'
    if (id.includes('@tauri-apps')) return 'vendor-tauri'
    if (id.includes('vue') || id.includes('pinia') || id.includes('vue-router') || id.includes('vue-i18n')) {
      return 'vendor-vue'
    }

    const packageName = getPackageName(id)
    if (!packageName) return 'vendor-misc'

    return `vendor-${packageName.replace(/[^a-zA-Z0-9_-]/g, '-')}`
  }

  return {
    base: './',
    plugins: [
      vue({
        template: {
          compilerOptions: {
            // 禁用模板中的类型检查
            isCustomElement: () => false
          }
        }
      })
    ],
    optimizeDeps: {
      include: []
    },
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src'),
        // Pin Vite to the stable CommonJS build without hardcoding the pnpm store version.
        'libsodium-wrappers-sumo': resolve(
          __dirname,
          'node_modules/libsodium-wrappers-sumo/dist/modules-sumo/libsodium-wrappers.js'
        )
      }
    },
    define: {
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(resolvedAppVersion),
    },
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern-compiler',
        },
      },
    },
    server: {
      port: 5180,
      host: true,
      strictPort: false
    },
    build: {
      outDir: 'dist',
      rollupOptions: {
        output: {
          manualChunks,
        },
      },
    }
  }
})
