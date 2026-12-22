/// <reference types="node" />

import { ImageResponse } from '@vercel/og'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { OgImageStatsItem, OgImageTemplate } from '../components/og-image-template.tsx'
import { siteConfig } from '../lib/config.ts'
import { mioSays, thoughts, timeline } from '../lib/data.ts'
import { dayjs, formatDate, formatDateCN } from '../lib/dayjs.ts'
import { readPostsFromDisk } from '../lib/posts/node.ts'
import { selectPosts } from '../lib/posts/shared.ts'
import type { PostMetadata } from '../lib/posts/shared.ts'

const SIZE = { width: 1200, height: 630 }
const CONCURRENCY = 4
const outputDirectory = path.join(process.cwd(), 'public', 'og')

type ImageOptions = ConstructorParameters<typeof ImageResponse>[1]

async function renderPng(element: React.ReactElement, options: ImageOptions): Promise<Buffer> {
  const response = new ImageResponse(element, options)
  return Buffer.from(await response.arrayBuffer())
}

async function generateHomeImage(
  posts: PostMetadata[],
  fontOptions: ImageOptions,
): Promise<Buffer> {
  const iconData = await readFile(path.join(process.cwd(), 'public/icon-192.png'))

  const allDates = [
    ...posts.map((p) => p.date),
    ...thoughts.map((t) => t.date),
    ...mioSays.map((m) => m.date),
    ...timeline.map((t) => t.date),
  ]
    .filter(Boolean)
    .map((date) => dayjs(date))
    .toSorted((a, b) => b.valueOf() - a.valueOf())

  const latestDate = allDates.at(0)
  const lastUpdated = latestDate ? formatDateCN(latestDate) : ''

  return renderPng(
    <OgImageTemplate
      title={siteConfig.name}
      iconData={iconData}
      metaContent={
        lastUpdated && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <div
              style={{
                fontSize: 18,
                color: '#888888',
                fontWeight: 500,
              }}
            >
              {`更新于 ${lastUpdated}`}
            </div>
          </div>
        )
      }
      bodyContent={
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '36px',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: 22,
              color: '#666666',
              fontWeight: 400,
              lineHeight: 1.4,
            }}
          >
            {siteConfig.description}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '60px',
            }}
          >
            <OgImageStatsItem number={posts.length} label="篇文章" />
            <OgImageStatsItem number={thoughts.length} label="条碎碎念" />
            <OgImageStatsItem number={mioSays.length} label="条 Mio 说" />
            <OgImageStatsItem number={timeline.length} label="件大事记" />
          </div>
        </div>
      }
    />,
    fontOptions,
  )
}

async function generatePostImage(
  post: PostMetadata,
  iconData: Buffer,
  fontOptions: ImageOptions,
): Promise<Buffer> {
  const formattedDate = formatDate(post.date, 'full')

  return renderPng(
    <OgImageTemplate
      title={post.title}
      iconData={iconData}
      metaContent={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div
            style={{
              fontSize: 18,
              color: '#888888',
              fontWeight: 500,
            }}
          >
            {formattedDate}
          </div>

          {post.readingTime && (
            <div
              style={{
                width: '1px',
                height: '16px',
                background: '#d0d0d0',
              }}
            />
          )}

          {post.readingTime && (
            <div
              style={{
                fontSize: 18,
                color: '#888888',
                fontWeight: 500,
              }}
            >
              {`${post.readingTime} 分钟`}
            </div>
          )}
        </div>
      }
      bodyContent={
        post.excerpt && (
          <div
            style={{
              display: 'flex',
              fontSize: 22,
              color: '#666666',
              fontWeight: 400,
              lineHeight: 1.6,
              maxHeight: '120px',
              overflow: 'hidden',
            }}
          >
            {post.excerpt}
          </div>
        )
      }
    />,
    fontOptions,
  )
}

async function mapWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let index = 0
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const item = items[index++]
      await worker(item)
    }
  })
  await Promise.all(runners)
}

async function main() {
  const [fontData, iconData] = await Promise.all([
    readFile(path.join(process.cwd(), 'assets/fonts/SourceHanSansSC-Regular.otf')),
    readFile(path.join(process.cwd(), 'public/icon-192.png')),
  ])

  const fontOptions: ImageOptions = {
    ...SIZE,
    fonts: [
      {
        name: 'Noto Sans SC',
        data: fontData,
        style: 'normal',
        weight: 400,
      },
    ],
  }

  await mkdir(outputDirectory, { recursive: true })

  const allPosts = await readPostsFromDisk()
  const posts = selectPosts(allPosts, {}, false)
  // 草稿页面也可通过 URL 访问，同样生成其 OG 图片；首页统计仍只计已发布文章
  const postsForOg = selectPosts(allPosts, { includeDrafts: true }, false)

  await writeFile(
    path.join(outputDirectory, 'home.png'),
    await generateHomeImage(posts, fontOptions),
  )

  await mapWithConcurrency(postsForOg, CONCURRENCY, async (post) => {
    const png = await generatePostImage(post, iconData, fontOptions)
    await writeFile(path.join(outputDirectory, `${post.slug}.png`), png)
  })

  console.log(`OG images generated: 1 home + ${postsForOg.length} posts -> public/og/`)
}

main().catch((error) => {
  console.error('Error generating OG images:', error)
  process.exit(1)
})
