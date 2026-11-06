import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import App from './App.vue'
import './style.css'
import './styles/tokens.css'
import './styles/_variables.scss'
import './assets/code-themes.css'
import i18n from './i18n'
import { bootstrapApp } from './bootstrap'
import brandIcon from './assets/logo.png'

function updateAppIcon() {
  const selector = "link[rel~='icon']"
  let link = document.querySelector<HTMLLinkElement>(selector)

  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }

  link.type = 'image/png'
  link.href = brandIcon
}

updateAppIcon()

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.use(i18n)

async function startApp() {
  await bootstrapApp()
  app.mount('#app')
}

void startApp()
