import { bindings, defineConfig, defineWorker } from 'cf/config'

export default defineConfig({
  worker: defineWorker({
    name: 'viki-blog',
    entrypoint: 'vinext/server/fetch-handler',
    compatibilityDate: '2026-12-22',
    compatibilityFlags: ['nodejs_compat'],
    assets: {
      htmlHandling: 'none',
      notFoundHandling: 'none',
      runWorkerFirst: ['/*', '!/_next/static/*', '!/*/_next/static/*'],
    },
    env: {
      ASSETS: bindings.assets(),
      VINEXT_KV_CACHE: bindings.kv(),
      RATE_LIMIT: bindings.kv(),
      API_SECRET_KEY: bindings.secret(),
      GITHUB_TOKEN: bindings.secret(),
      GITHUB_APP_ID: bindings.secret(),
      GITHUB_APP_INSTALLATION_ID: bindings.secret(),
      GITHUB_APP_PRIVATE_KEY: bindings.secret(),
    },
  }),
})
