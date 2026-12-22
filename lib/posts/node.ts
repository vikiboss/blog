import fs from 'node:fs/promises'
import path from 'node:path'
import matter from 'gray-matter'
import { cleanMarkdownContent } from '../markdown/index.ts'
import { calculateReadingTime } from '../markdown/reading-time.ts'
import { countWords } from '../markdown/word-count.ts'

import type { Post } from './shared.ts'

export interface PostSource {
  /** 相对于 posts 目录的路径，例如 "2022/css-history-and-perf.md" */
  path: string
  content: string
}

const IMG_REGEXP = /!\[[^\]]*]\(\s*<?([^>\s)]+(?:\)[^>\s)]*)?)>?(?:\s+["'(].*?["')])?\s*\)/g

function getSlug(relativePath: string): string {
  const fileName = relativePath.slice(relativePath.lastIndexOf('/') + 1)
  const dotIndex = fileName.lastIndexOf('.')
  return dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName
}

export function parsePost(relativePath: string, fileContents: string): Post {
  const slug = getSlug(relativePath)
  const { data, content } = matter(fileContents)
  const images = [...content.matchAll(IMG_REGEXP)].map((m) => m[1])

  return {
    slug,
    title: data.title || slug,
    topic: data.topic || '生活',
    date: new Date(data.date).toISOString(),
    tags: data.tags || [],
    images: data.top_image ? [...new Set([data.top_image, ...images])] : images,
    wordCount: countWords(cleanMarkdownContent(content)),
    readingTime: calculateReadingTime(content),
    excerpt: data.excerpt || '',
    author: data.author || '',
    draft: data.draft || false,
    archived: data.archived || false,
    top: data.top || false,
    isOriginal: data.isOriginal !== undefined ? data.isOriginal : true,
    topImage: data.top_image || undefined,
    content,
  }
}

export function buildPosts(sources: PostSource[]): Post[] {
  return sources
    .map((source) => parsePost(source.path, source.content))
    .toSorted((a, b) => (a.date < b.date ? 1 : -1))
}

async function listMarkdownFiles(dir: string, baseDir: string = dir): Promise<string[]> {
  try {
    await fs.access(dir)
  } catch {
    return []
  }

  const files: string[] = []
  const entries = await fs.readdir(dir, { withFileTypes: true })

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      files.push(...(await listMarkdownFiles(fullPath, baseDir)))
    } else if (entry.isFile() && (entry.name.endsWith('.md') || entry.name.endsWith('.mdx'))) {
      files.push(path.relative(baseDir, fullPath).split(path.sep).join('/'))
    }
  }

  return files
}

export async function readPostSources(postsDir: string): Promise<PostSource[]> {
  const relativePaths = await listMarkdownFiles(postsDir)

  return Promise.all(
    relativePaths.map(async (relativePath) => ({
      path: relativePath,
      content: await fs.readFile(path.join(postsDir, relativePath), 'utf8'),
    })),
  )
}

export async function readPostsFromDisk(
  postsDir: string = path.join(process.cwd(), 'posts'),
): Promise<Post[]> {
  return buildPosts(await readPostSources(postsDir))
}
