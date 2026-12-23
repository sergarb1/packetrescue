import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import { loadSave } from './services/persistence/storage'
import { applyTheme } from './services/theme/theme'
import './assets/styles/main.css'

// Tema guardado antes del primer render para evitar parpadeos.
applyTheme(loadSave().settings.theme)

// Service Worker: precachea la aplicación y las misiones para funcionar offline.
registerSW({ immediate: true })

createApp(App).use(createPinia()).mount('#app')
