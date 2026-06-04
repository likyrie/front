import { createApp } from 'vue'
import App from './App.vue'
import router from '@/router'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'

async function bootstrap() {
  if (import.meta.env.VITE_USE_MOCK === 'true') {
    await import('@/mock')
  }
  const pinia = createPinia()
  const app = createApp(App)
  app.use(router)
  app.use(pinia)
  app.use(ElementPlus)
  app.mount('#app')
}

bootstrap()
