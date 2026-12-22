import path from 'node:path'
import type { Plugin } from 'vite'
import { buildPosts, readPostSources } from '../lib/posts/node.ts'

const VIRTUAL_ID = 'virtual:posts'
const RESOLVED_ID = `\0${VIRTUAL_ID}`
const POST_EXTENSIONS = ['.md', '.mdx']

export function postsPlugin(): Plugin {
  let postsDir = path.join(process.cwd(), 'posts')

  const isPostFile = (file: string): boolean => {
    if (!file.startsWith(`${postsDir}${path.sep}`)) return false
    return POST_EXTENSIONS.some((ext) => file.endsWith(ext))
  }

  return {
    name: 'vite-plugin-posts',
    configResolved(config) {
      postsDir = path.join(config.root, 'posts')
    },
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID
    },
    async load(id) {
      if (id !== RESOLVED_ID) return

      const sources = await readPostSources(postsDir)
      for (const source of sources) {
        this.addWatchFile(path.join(postsDir, source.path))
      }

      const posts = buildPosts(sources)
      const serialized = JSON.stringify(posts)
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029')

      return `export const posts = ${serialized}`
    },
    handleHotUpdate(ctx) {
      if (!isPostFile(ctx.file)) return

      for (const environment of Object.values(ctx.server.environments)) {
        const mod = environment.moduleGraph.getModuleById(RESOLVED_ID)
        if (mod) environment.moduleGraph.invalidateModule(mod)
      }
      ctx.server.ws.send({ type: 'full-reload' })
      return []
    },
  }
}
