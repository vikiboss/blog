export interface PostMetadata {
  /** 文章唯一标识，基于文件名生成，例如 "2022/css-history-and-perf.md" -> "css-history-and-perf" */
  slug: string
  /** 文章标题，默认为 slug */
  title: string
  /** ISO 格式的发布日期字符串，例如 "2022-01-01T00:00:00.000Z" */
  date: string
  /** 文章主题，前端/技术/生活/笔记，四选一，默认为 "生活" */
  topic: string
  /** 文章标签数组，例如 ["JavaScript", "性能"] */
  tags: string[]
  /** 文章中使用的图片 URL 数组，包含 frontmatter 中的 top_image 和正文中的图片 */
  images: string[]
  /** 文章字数 */
  wordCount: number
  /** 文章预计阅读时间，单位分钟 */
  readingTime: number
  /** 文章摘要，默认为空字符串 */
  excerpt: string
  /** 文章作者，默认为空字符串 */
  author: string
  /** 文章是否为草稿，默认为 false */
  draft: boolean
  /** 文章是否归档，默认为 false */
  archived: boolean
  /** 文章是否置顶，默认为 false */
  top: boolean
  /** 文章是否原创，默认为 true */
  isOriginal: boolean
  /** 文章置顶图片 URL，frontmatter 中的 top_image，默认为 undefined */
  topImage: string | undefined
}

export interface Post extends PostMetadata {
  /** 文章内容，Markdown 格式 */
  content: string
}

export type SelectPostsOptions = {
  withContent?: boolean
  includeDrafts?: boolean
  isOriginal?: boolean
}

function toMetadata(post: Post): PostMetadata {
  return {
    slug: post.slug,
    title: post.title,
    date: post.date,
    topic: post.topic,
    tags: post.tags,
    images: post.images,
    wordCount: post.wordCount,
    readingTime: post.readingTime,
    excerpt: post.excerpt,
    author: post.author,
    draft: post.draft,
    archived: post.archived,
    top: post.top,
    isOriginal: post.isOriginal,
    topImage: post.topImage,
  }
}

export function selectPosts(
  posts: Post[],
  options: SelectPostsOptions & { withContent: true },
  isDevMode: boolean,
): Post[]
export function selectPosts(
  posts: Post[],
  options?: SelectPostsOptions & { withContent?: false },
  isDevMode?: boolean,
): PostMetadata[]
export function selectPosts(
  posts: Post[],
  options: SelectPostsOptions,
  isDevMode?: boolean,
): (PostMetadata | Post)[]
export function selectPosts(
  posts: Post[],
  options: SelectPostsOptions = {},
  isDevMode: boolean = false,
): (PostMetadata | Post)[] {
  const { withContent = false, includeDrafts = false, isOriginal } = options

  // 开发模式下显示所有文章（包括草稿），生产环境下过滤草稿。归档文章统一不显示。
  const visiblePosts =
    isDevMode || includeDrafts
      ? posts.filter((post) => !post.archived)
      : posts.filter((post) => !post.draft && !post.archived)

  const matchedPosts = visiblePosts.filter(
    (post) => isOriginal === undefined || post.isOriginal === isOriginal,
  )

  return withContent ? matchedPosts : matchedPosts.map(toMetadata)
}
