import { describe, expect, it } from 'vitest'
import { selectPosts } from './shared'
import type { Post } from './shared'

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    slug: 'post',
    title: '文章',
    date: '2024-01-01T00:00:00.000Z',
    topic: '技术',
    tags: ['JavaScript'],
    images: [],
    wordCount: 100,
    readingTime: 1,
    excerpt: '摘要',
    author: 'Viki',
    draft: false,
    archived: false,
    top: false,
    isOriginal: true,
    topImage: undefined,
    content: '# 正文',
    ...overrides,
  }
}

const postsFixture: Post[] = [
  makePost({ slug: 'published-original', date: '2024-03-01T00:00:00.000Z' }),
  makePost({ slug: 'published-translation', isOriginal: false }),
  makePost({ slug: 'draft', draft: true }),
  makePost({ slug: 'archived', archived: true }),
  makePost({ slug: 'draft-archived', draft: true, archived: true }),
]

describe('selectPosts', () => {
  it('生产模式下过滤草稿与归档文章', () => {
    const result = selectPosts(postsFixture, {}, false)

    expect(result.map((post) => post.slug)).toEqual(['published-original', 'published-translation'])
  })

  it('开发模式下包含草稿但仍过滤归档文章', () => {
    const result = selectPosts(postsFixture, {}, true)

    expect(result.map((post) => post.slug)).toEqual([
      'published-original',
      'published-translation',
      'draft',
    ])
  })

  it('显式 includeDrafts 时包含草稿但仍过滤归档文章', () => {
    const result = selectPosts(postsFixture, { includeDrafts: true }, false)

    expect(result.map((post) => post.slug)).toEqual([
      'published-original',
      'published-translation',
      'draft',
    ])
  })

  it('按 isOriginal 过滤原创与翻译文章', () => {
    expect(selectPosts(postsFixture, { isOriginal: true }, false).map((p) => p.slug)).toEqual([
      'published-original',
    ])
    expect(selectPosts(postsFixture, { isOriginal: false }, false).map((p) => p.slug)).toEqual([
      'published-translation',
    ])
  })

  it('默认仅返回元数据，不包含 content 字段', () => {
    const [post] = selectPosts(postsFixture, {}, false)

    expect(post).not.toHaveProperty('content')
  })

  it('withContent 为 true 时返回完整文章内容', () => {
    const [post] = selectPosts(postsFixture, { withContent: true }, false)

    expect(post.content).toBe('# 正文')
  })

  it('不修改传入的数组', () => {
    const snapshot = structuredClone(postsFixture)

    selectPosts(postsFixture, { withContent: true }, true)

    expect(postsFixture).toEqual(snapshot)
  })
})
