import { describe, expect, it, vi } from 'vitest'
import type { Post } from './shared'

const fixturePosts: Post[] = vi.hoisted(() => [
  {
    slug: 'react-hooks',
    title: 'React Hooks 指南',
    date: '2024-06-01T00:00:00.000Z',
    topic: '技术',
    tags: ['React', 'JavaScript'],
    images: [],
    wordCount: 1200,
    readingTime: 5,
    excerpt: 'Hooks 指南',
    author: 'Viki',
    draft: false,
    archived: false,
    top: false,
    isOriginal: true,
    topImage: undefined,
    content: '# React Hooks 指南',
  },
  {
    slug: 'react-perf',
    title: 'React 性能优化',
    date: '2024-05-01T00:00:00.000Z',
    topic: '技术',
    tags: ['React', '性能'],
    images: [],
    wordCount: 900,
    readingTime: 4,
    excerpt: '性能优化',
    author: 'Viki',
    draft: false,
    archived: false,
    top: false,
    isOriginal: true,
    topImage: undefined,
    content: '# React 性能优化',
  },
  {
    slug: 'translated',
    title: '译文',
    date: '2024-04-01T00:00:00.000Z',
    topic: '技术',
    tags: ['CSS'],
    images: [],
    wordCount: 800,
    readingTime: 3,
    excerpt: '译文摘要',
    author: '原作者',
    draft: false,
    archived: false,
    top: false,
    isOriginal: false,
    topImage: undefined,
    content: '# 译文',
  },
  {
    slug: 'draft-post',
    title: '草稿',
    date: '2024-07-01T00:00:00.000Z',
    topic: '生活',
    tags: [],
    images: [],
    wordCount: 100,
    readingTime: 1,
    excerpt: '',
    author: '',
    draft: true,
    archived: false,
    top: false,
    isOriginal: true,
    topImage: undefined,
    content: '# 草稿',
  },
  {
    slug: 'archived-post',
    title: '归档',
    date: '2022-01-01T00:00:00.000Z',
    topic: '生活',
    tags: [],
    images: [],
    wordCount: 100,
    readingTime: 1,
    excerpt: '',
    author: '',
    draft: false,
    archived: true,
    top: false,
    isOriginal: true,
    topImage: undefined,
    content: '# 归档',
  },
])

vi.mock('virtual:posts', () => ({ posts: fixturePosts }))

const { getAllPosts, getPostBySlug, getRecommendedPosts } = await import('./index')

describe('getAllPosts', () => {
  it('默认返回已发布文章的元数据（不含 content）', async () => {
    const posts = await getAllPosts()

    expect(posts.map((post) => post.slug)).toEqual(['react-hooks', 'react-perf', 'translated'])
    expect(posts[0]).not.toHaveProperty('content')
  })

  it('withContent 为 true 时返回完整文章', async () => {
    const posts = await getAllPosts({ withContent: true })

    expect(posts[0].content).toBe('# React Hooks 指南')
  })

  it('支持按 isOriginal 过滤', async () => {
    const translations = await getAllPosts({ isOriginal: false })

    expect(translations.map((post) => post.slug)).toEqual(['translated'])
  })
})

describe('getPostBySlug', () => {
  it('返回完整文章', async () => {
    const post = await getPostBySlug('react-hooks')

    expect(post?.title).toBe('React Hooks 指南')
    expect(post?.content).toBe('# React Hooks 指南')
  })

  it('找不到或不对外展示的归档文章返回 null', async () => {
    await expect(getPostBySlug('missing')).resolves.toBeNull()
    await expect(getPostBySlug('archived-post')).resolves.toBeNull()
  })
})

describe('getRecommendedPosts', () => {
  it('返回指定数量且不包含当前文章', async () => {
    const recommended = await getRecommendedPosts('react-hooks', 2)

    expect(recommended).toHaveLength(2)
    expect(recommended.map((post) => post.slug)).not.toContain('react-hooks')
    expect(new Set(recommended.map((post) => post.slug)).size).toBe(recommended.length)
  })

  it('结果按发布时间倒序排列', async () => {
    const recommended = await getRecommendedPosts('react-hooks', 5)
    const dates = recommended.map((post) => post.date)

    expect(dates).toEqual(dates.toSorted().reverse())
  })

  it('当前文章不存在时返回最新的前 N 篇', async () => {
    const recommended = await getRecommendedPosts('missing-slug', 2)

    expect(recommended.map((post) => post.slug)).toEqual(['react-hooks', 'react-perf'])
  })

  it('结果仅包含元数据', async () => {
    const [recommended] = await getRecommendedPosts('react-hooks', 1)

    expect(recommended).not.toHaveProperty('content')
  })
})
