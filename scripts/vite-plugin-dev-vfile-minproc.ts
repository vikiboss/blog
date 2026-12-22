import type { Plugin } from 'vite'

const VFILE_IMPORTS_MINPROC_RE = /(?:^|\/)node_modules\/vfile\/lib\/index\.js$/

function resolveVfileMinproc(source: string, importer?: string) {
  if (source !== '#minproc' || !importer || !VFILE_IMPORTS_MINPROC_RE.test(importer)) return
  return importer.replace(/lib\/index\.js$/, 'lib/minproc.browser.js')
}

// 开发模式下预构建的 vfile 会导入 node:process，Cloudflare module runner
// 动态 import 该内置模块时会触发 Miniflare 模块回退服务的断言。
// 这里把 vfile 的 #minproc 指向其自带的浏览器实现，避开 node:process。
export function devVfileMinprocPlugin(): Plugin {
  const resolveVfileMinprocPlugin = {
    name: 'dev-vfile-minproc',
    resolveId: {
      order: 'pre' as const,
      handler: resolveVfileMinproc,
    },
  }

  return {
    name: 'dev-vfile-minproc-plugin',
    apply: 'serve',
    enforce: 'pre',
    configEnvironment(name) {
      if (name === 'client') return
      return {
        optimizeDeps: {
          rolldownOptions: { plugins: [resolveVfileMinprocPlugin] },
        },
      }
    },
    resolveId: resolveVfileMinproc,
  }
}
