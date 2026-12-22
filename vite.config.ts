import { cloudflare } from '@cloudflare/vite-plugin'
import { kvDataAdapter } from '@vinext/cloudflare/cache/kv-data-adapter'
import { defineConfig } from 'vite'
import vinext, { type NextConfig } from 'vinext'
import { postsPlugin } from './scripts/vite-plugin-posts.ts'
import { externalWasmPlugin } from './scripts/vite-plugin-external-wasm.ts'
import { devVfileMinprocPlugin } from './scripts/vite-plugin-dev-vfile-minproc.ts'

const nextConfig: NextConfig = {
  pageExtensions: ['ts', 'tsx'],
  reactStrictMode: true,
  crossOrigin: 'anonymous',
  images: {
    unoptimized: true,
  },
  headers: async () => [
    {
      source: '/:file(apple-icon|icon-.*|avatar|vip)\\.(png|jpe?g|webp|avif)',
      headers: [
        {
          key: 'Cache-Control',
          value: 'public, max-age=31536000, immutable',
        },
      ],
    },
  ],
}

export default defineConfig({
  plugins: [
    postsPlugin(),
    externalWasmPlugin(),
    devVfileMinprocPlugin(),
    vinext({
      nextConfig,
      react: {
        compiler: true,
      },
      cache: {
        data: kvDataAdapter(),
      },
    }),
    cloudflare({
      viteEnvironment: {
        name: 'rsc',
        childEnvironments: ['ssr'],
      },
    }),
  ],
})
