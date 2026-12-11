declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

declare module '*.css?inline' {
  const content: string
  export default content
}

// For tests - mock host API
interface Window {
  electronAPI?: Record<string, any>
}