import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import './assets/styles/main.css'

// Service Worker: precachea la aplicación y las misiones para funcionar offline.
registerSW({ immediate: true })

createApp(App).use(createPinia()).mount('#app')
