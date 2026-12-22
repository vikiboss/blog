import path from 'node:path'
import type { Plugin } from 'vite'
import { buildPosts, readPostSources } from '../lib/posts/node.ts'

const VIRTUAL_ID = 'virtual:posts'
const RESOLVED_ID = `\0${VIRTUAL_ID}`
const POST_EXTENSIONS = ['.md', '.mdx']

export function postsPlugin(): Plugin {
  let postsDir = path.join(process.cwd(), 'posts')
  let isBuild = false
  let lastHotUpdateTimestamp = 0

  const isPostFile = (file: string): boolean => {
    if (!file.startsWith(`${postsDir}${path.sep}`)) return false
    return POST_EXTENSIONS.some((ext) => file.endsWith(ext))
  }

  return {
    name: 'vite-plugin-posts',
    configResolved(config) {
      postsDir = path.join(config.root, 'posts')
      isBuild = config.command === 'build'
    },
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID
    },
    async load(id) {
      if (id !== RESOLVED_ID) return

      const sources = await readPostSources(postsDir)
      // 开发模式下 Vite 已监听整个项目根目录。若在 serve 阶段调用 addWatchFile，
      // Vite 会把 Markdown 当作模块依赖加入模块图，HMR 时按 JS 解析并报错。
      // 构建监听模式仍需要显式声明依赖，文章变更后才能触发重新构建。
      if (isBuild) {
        for (const source of sources) {
          this.addWatchFile(path.join(postsDir, source.path))
        }
      }

      const posts = buildPosts(sources)
      const serialized = JSON.stringify(posts)
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029')

      return `export const posts = ${serialized}`
    },
    hotUpdate(ctx) {
      if (!isPostFile(ctx.file)) return

      // hotUpdate 会在每个环境中各调用一次，只在首次处理本次文章变更。
      if (ctx.timestamp !== lastHotUpdateTimestamp) {
        lastHotUpdateTimestamp = ctx.timestamp
        for (const environment of Object.values(ctx.server.environments)) {
          const mod = environment.moduleGraph.getModuleById(RESOLVED_ID)
          if (mod) environment.moduleGraph.invalidateModule(mod)
        }
        ctx.server.ws.send({ type: 'full-reload' })
      }
      return []
    },
  }
}
