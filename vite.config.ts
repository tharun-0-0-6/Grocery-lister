import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['images/rice.jpg', 'images/milk.jpg', 'images/eggs.jpg', 'images/sugar.jpg', 'images/oil.jpg', 'icons/app-icon.svg'],
      manifest: {
        name: 'My Grocery List',
        short_name: 'Grocery List',
        description: 'A simple offline grocery list',
        theme_color: '#f8faf8',
        background_color: '#f8faf8',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/icons/app-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }
        ]
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,svg,jpg,jpeg,png,webp,woff2}']
      }
    })
  ]
})
