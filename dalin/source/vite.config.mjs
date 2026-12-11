import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { officialMediaPlugin } from './tools/official-media.mjs'

export default defineConfig({
  server: { host: 'localhost', port: 5816, strictPort: true },
  esbuild: { jsx: 'automatic' },
  plugins: [officialMediaPlugin(fileURLToPath(new URL('.', import.meta.url)))],
})
