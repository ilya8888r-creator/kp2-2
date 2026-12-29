import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vitejs.dev/config/
export default defineConfig({
  // Локально /api передається до Worker (npx wrangler dev --port 8787).
  server: {
    proxy: { '/api': 'http://localhost:8787' },
  },
  plugins: [vue(), VitePWA({
    registerType: 'prompt',
    injectRegister: false,

    pwaAssets: {
      disabled: false,
      config: true,
    },

    manifest: {
      name: 'TaskFlow',
      short_name: 'TaskFlow',
      description: 'Прогресивний вебзастосунок для організації завдань',
      theme_color: '#2563eb',
    },

    workbox: {
      globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
      cleanupOutdatedCaches: true,
      clientsClaim: true,
      // Приватні відповіді API не обслуговуються сервіс-воркером.
      navigateFallbackDenylist: [/^\/api\//],
    },

    devOptions: {
      enabled: false,
      navigateFallback: 'index.html',
      suppressWarnings: true,
      type: 'module',
    },
  })],
})