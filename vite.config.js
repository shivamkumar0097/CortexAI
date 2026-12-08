import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { handleChat } from './server/chat.js'

const handlerPath = resolve(process.cwd(), 'server', 'chat.js')

const apiPlugin = {
  name: 'cortexai-api',
  configureServer(server) {
    server.middlewares.use('/api/chat', (req, res, next) => {
      handleChat(req, res).catch(next)
    })
    server.watcher.add(handlerPath)
    server.watcher.on('change', (file) => {
      if (resolve(file) === handlerPath) server.restart()
    })
  },
  configurePreviewServer(server) {
    server.middlewares.use('/api/chat', (req, res, next) => {
      handleChat(req, res).catch(next)
    })
  },
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    apiPlugin,
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: false,
      includeAssets: ['favicon.png', 'CortexAI.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff,woff2,ttf,webmanifest,xml,txt}'],
        globIgnores: ['**/*.map'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4174 },
})
