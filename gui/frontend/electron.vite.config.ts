import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  main: {
    build: { rolldownOptions: { input: { index: resolve('electron/main.ts') } } }
  },
  preload: {
    build: { rolldownOptions: { input: { index: resolve('electron/preload.ts') } } }
  },
  renderer: {
    root: resolve('src'),
    build: { rolldownOptions: { input: resolve('src/index.html') } },
    resolve: {
      alias: {
        '@renderer': resolve('src')
      }
    },
    plugins: [react(), tailwindcss()]
  }
})
