import Image from 'next/image'
import { Tooltip } from '@/components/tooltip'
import { RSSIcon } from '@/icons/rss'
import { BackToTop } from '@/components/back-to-top'
import { countWords } from '@/lib/markdown/word-count'
import { siteConfig } from '@/lib/config'
import { pages, mioSays } from '@/lib/data'
import { getThoughtsPage } from '@/actions/thoughts'
import { ThoughtsPageContent } from '@/components/thoughts-page-content'
import { generateCanonicalUrl, generateBreadcrumbSchema, generateWebPageSchema } from '@/lib/seo'

import type { Metadata } from 'next'

export const revalidate = 86400 // 缓存 1 天

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: pages.mioSays.title,
    description: pages.mioSays.description,
    alternates: {
      canonical: generateCanonicalUrl(pages.mioSays.slug),
    },
    openGraph: {
      type: 'website',
      locale: siteConfig.locale.replace('-', '_'),
      url: generateCanonicalUrl(pages.mioSays.slug),
      title: `${pages.mioSays.title} | ${siteConfig.name}`,
      description: pages.mioSays.description,
      siteName: siteConfig.name,
      images: [
        {
          url: `${siteConfig.url}/og/home.png`,
          width: 1200,
          height: 630,
          alt: pages.mioSays.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${pages.mioSays.title} | ${siteConfig.name}`,
      description: pages.mioSays.description,
      images: [`${siteConfig.url}/og/home.png`],
    },
  }
}

export default async function MioSaysPage() {
  // 按日期从新到旧排序
  const sortedMioSays = mioSays.toSorted((a, b) => (a.date < b.date ? 1 : -1))

  const totalWords = sortedMioSays.reduce((sum, mioSay) => {
    return sum + (mioSay.content ? countWords(mioSay.content) : 0)
  }, 0)

  // 首屏加载前 5 条
  const { items: initialItems, hasMore: initialHasMore } = await getThoughtsPage('mio-says', 1)

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            generateWebPageSchema(
              pages.mioSays.title,
              pages.mioSays.description,
              pages.mioSays.slug,
            ),
          ),
        }}
      />
      {/* Back to Top Button */}
      <BackToTop />

      {/* Preconnect to external domains for better performance */}
      <link rel="preconnect" href="https://s2.loli.net" />
      <link rel="dns-prefetch" href="https://s2.loli.net" />
      <link rel="preconnect" href="https://image.viki.moe" />
      <link rel="dns-prefetch" href="https://image.viki.moe" />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            generateBreadcrumbSchema([
              { name: '首页', url: '/' },
              { name: pages.mioSays.title, url: pages.mioSays.slug },
            ]),
          ),
        }}
      />
      {/* 页面内容 */}
      <div className="space-y-12 py-8 sm:py-12">
        {/* Header */}
        <section className="flex flex-row gap-6 sm:items-start sm:justify-between">
          <div className="flex-1 space-y-3">
            <div className="flex items-baseline gap-2">
              <h1 className="text-mio-pink text-3xl font-bold sm:text-4xl">
                {pages.mioSays.title}
              </h1>
              <Tooltip content="订阅 RSS">
                <a
                  href="/mio-says/rss"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group/btn text-text-secondary sm:hover:bg-bg-secondary sm:hover:text-text-primary active:bg-bg-secondary active:text-text-primary inline-flex items-center justify-center rounded px-1 text-sm transition-colors"
                  aria-label="RSS"
                >
                  <span className="inline-flex items-center gap-1 transition-transform group-active/btn:scale-90">
                    <RSSIcon className="h-3.5 w-3.5" />
                    RSS
                  </span>
                </a>
              </Tooltip>
            </div>
            <p className="text-text-secondary">
              {`${pages.mioSays.description}，共 ${sortedMioSays.length.toLocaleString('zh-Hans-CN')} 条内容，累计 ${totalWords.toLocaleString('zh-Hans-CN')} 字。`}
            </p>
          </div>
          <div className="shrink-0 self-end">
            <Image
              src="https://s2.loli.net/2025/11/21/CcTp4FnkGH6dO1g.png"
              alt={`${siteConfig.lover.name} with ${siteConfig.author.name}`}
              width={160}
              height={100}
              className="h-auto w-32 rounded-md sm:w-40"
              priority
            />
          </div>
        </section>

        {/* Mio Says Timeline */}
        <section className="space-y-4">
          <ThoughtsPageContent
            type="mio-says"
            initialItems={initialItems}
            initialHasMore={initialHasMore}
            mioTheme
            emptyMessage={`${siteConfig.lover.name} 还没有说什么`}
            contentPrefix={`${siteConfig.lover.name} 说`}
          />
        </section>
      </div>
    </>
  )
}
