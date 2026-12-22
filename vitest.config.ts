import path from 'node:path'
import { defineConfig } from 'vitest/config'
import { postsPlugin } from './scripts/vite-plugin-posts.ts'

export default defineConfig({
  plugins: [postsPlugin()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './'),
    },
  },
})
