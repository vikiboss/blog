import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildPosts, parsePost, readPostSources, readPostsFromDisk } from './node'

const tempDirs: string[] = []

async function createTempPostsDir(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ottai-posts-'))
  tempDirs.push(dir)

  for (const [relativePath, content] of Object.entries(files)) {
    const fullPath = path.join(dir, relativePath)
    await mkdir(path.dirname(fullPath), { recursive: true })
    await writeFile(fullPath, content, 'utf8')
  }

  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('parsePost', () => {
  it('从嵌套路径提取 slug 并解析完整 frontmatter', () => {
    const post = parsePost(
      '2024/hello-world.md',
      `---
title: 你好世界
date: '2024-06-01T08:00:00.000Z'
topic: 技术
tags:
  - React
  - TypeScript
excerpt: 这是一段摘要
author: Viki
draft: true
archived: true
top: true
isOriginal: false
top_image: https://example.com/cover.png
---

# 正文内容
`,
    )

    expect(post.slug).toBe('hello-world')
    expect(post.title).toBe('你好世界')
    expect(post.date).toBe('2024-06-01T08:00:00.000Z')
    expect(post.topic).toBe('技术')
    expect(post.tags).toEqual(['React', 'TypeScript'])
    expect(post.excerpt).toBe('这是一段摘要')
    expect(post.author).toBe('Viki')
    expect(post.draft).toBe(true)
    expect(post.archived).toBe(true)
    expect(post.top).toBe(true)
    expect(post.isOriginal).toBe(false)
    expect(post.topImage).toBe('https://example.com/cover.png')
    expect(post.content).toContain('# 正文内容')
  })

  it('支持 .mdx 文件并保留文件名中的其他点号', () => {
    const post = parsePost(
      'notes/v1.2.release.mdx',
      `---
title: Release
date: '2024-01-01T00:00:00.000Z'
---
content`,
    )

    expect(post.slug).toBe('v1.2.release')
  })

  it('缺少 frontmatter 字段时使用默认值', () => {
    const post = parsePost(
      'fallback.md',
      `---
date: '2024-01-01T00:00:00.000Z'
---
正文`,
    )

    expect(post.slug).toBe('fallback')
    expect(post.title).toBe('fallback')
    expect(post.topic).toBe('生活')
    expect(post.tags).toEqual([])
    expect(post.excerpt).toBe('')
    expect(post.author).toBe('')
    expect(post.draft).toBe(false)
    expect(post.archived).toBe(false)
    expect(post.top).toBe(false)
    expect(post.isOriginal).toBe(true)
    expect(post.topImage).toBeUndefined()
  })

  it('提取正文图片并将 top_image 去重后放在首位', () => {
    const post = parsePost(
      'images.md',
      `---
title: 图片
date: '2024-01-01T00:00:00.000Z'
top_image: https://example.com/a.png
---
![a](https://example.com/a.png)
![b](https://example.com/b.png "标题")
![c](<https://example.com/c.png>)
`,
    )

    expect(post.images).toEqual([
      'https://example.com/a.png',
      'https://example.com/b.png',
      'https://example.com/c.png',
    ])
  })

  it('计算字数与阅读时间', () => {
    const post = parsePost(
      'stats.md',
      `---
title: 统计
date: '2024-01-01T00:00:00.000Z'
---
${'这是一段用于统计字数的中文内容。'.repeat(50)}`,
    )

    expect(post.wordCount).toBeGreaterThan(0)
    expect(post.readingTime).toBeGreaterThan(0)
  })
})

describe('buildPosts', () => {
  it('按日期倒序排列文章', () => {
    const posts = buildPosts([
      {
        path: 'old.md',
        content: `---\ntitle: Old\ndate: '2023-01-01T00:00:00.000Z'\n---\nold`,
      },
      {
        path: 'new.md',
        content: `---\ntitle: New\ndate: '2024-01-01T00:00:00.000Z'\n---\nnew`,
      },
      {
        path: 'mid.md',
        content: `---\ntitle: Mid\ndate: '2023-06-01T00:00:00.000Z'\n---\nmid`,
      },
    ])

    expect(posts.map((post) => post.slug)).toEqual(['new', 'mid', 'old'])
  })
})

describe('readPostSources / readPostsFromDisk', () => {
  it('递归读取 .md 和 .mdx 并忽略其他文件', async () => {
    const dir = await createTempPostsDir({
      'a.md': `---\ntitle: A\ndate: '2024-01-01T00:00:00.000Z'\n---\nA`,
      '2024/b.mdx': `---\ntitle: B\ndate: '2024-02-01T00:00:00.000Z'\n---\nB`,
      'notes/c.txt': 'ignored',
      'notes/assets/image.png': 'ignored',
    })

    const sources = await readPostSources(dir)

    expect(sources.map((source) => source.path).toSorted()).toEqual(['2024/b.mdx', 'a.md'])
    expect(sources.find((source) => source.path === '2024/b.mdx')?.content).toContain('title: B')
  })

  it('目录不存在时返回空数组', async () => {
    const dir = path.join(os.tmpdir(), `missing-posts-${Date.now()}`)

    await expect(readPostSources(dir)).resolves.toEqual([])
    await expect(readPostsFromDisk(dir)).resolves.toEqual([])
  })

  it('从磁盘构建并按日期倒序排列的文章列表', async () => {
    const dir = await createTempPostsDir({
      'old.md': `---\ntitle: Old\ndate: '2023-01-01T00:00:00.000Z'\n---\nold`,
      'new.md': `---\ntitle: New\ndate: '2024-01-01T00:00:00.000Z'\n---\nnew`,
    })

    const posts = await readPostsFromDisk(dir)

    expect(posts.map((post) => post.slug)).toEqual(['new', 'old'])
  })
})
