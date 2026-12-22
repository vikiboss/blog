import { dayjs, TZ_SHANGHAI } from '@/lib/dayjs'
import { YEAR_DESC_MAP } from '@/lib/utils/year-desc'
import { MarkdownLite } from '@/components/markdown-lite'

import type { TimelineItem } from '@/lib/data'
import { cn } from 'cn'

interface TimelineViewProps {
  items: TimelineItem[]
}

export async function TimelineView({ items }: TimelineViewProps) {
  // 按年份分组（使用现代化的 Object.groupBy）
  const timelineByYear = Object.groupBy(items, (item) => {
    const date = dayjs(item.date)
    return date.isValid() ? String(date.year()) : '0'
  })

  // 按年份降序排列（最新的年份在前）
  const sortedYears = Object.keys(timelineByYear)
    .map(Number)
    .toSorted((a, b) => b - a)

  return (
    <div className="space-y-12">
      {sortedYears.map((year, idx) => {
        const yearItems = timelineByYear[year] ?? []

        // 按日期降序排列（同一年内最新的在前）
        const sortedItems = yearItems.toSorted((a, b) => {
          const dateA = dayjs(a.date)
          const dateB = dayjs(b.date)
          return dateB.valueOf() - dateA.valueOf()
        })

        const startIdxOfAll = sortedYears
          .slice(0, idx)
          .reduce((sum, y) => sum + (timelineByYear[y]?.length ?? 0), 0)

        return (
          <div key={year} className="space-y-4">
            {/* 年份标题 */}
            <h2 className="text-text-primary text-xl font-bold sm:text-2xl" id={`year-${year}`}>
              <span>{year}</span>
              <span className="text-text-tertiary mx-1">/</span>
              <span className="text-text-tertiary">{YEAR_DESC_MAP.get(year)}</span>
              <span className="text-text-tertiary mx-1 text-base font-normal sm:text-lg">
                ({yearItems.length.toLocaleString('zh-Hans-CN')})
              </span>
            </h2>

            {/* 时间轴内容 */}
            <div className="border-border-secondary divide-border divide-y">
              {sortedItems.map((item, index) => {
                // 支持模糊时间格式
                const date = dayjs(item.date)
                let formattedDate = item.date

                if (date.isValid()) {
                  // 判断是否是完整日期（YYYY/MM/DD 或 YYYY-MM-DD）
                  const hasDay = /\d{4}[-/]\d{2}[-/]\d{2}/.test(item.date)
                  // 判断是否包含月份（YYYY/MM 或 YYYY-MM）
                  const hasMonth = /\d{4}[-/]\d{2}/.test(item.date)

                  if (hasDay) {
                    formattedDate = date.tz(TZ_SHANGHAI).format('M 月 D 日')
                  } else if (hasMonth) {
                    formattedDate = date.tz(TZ_SHANGHAI).format('M 月')
                  } else {
                    // 只有年份：不显示（年份已在标题中）
                    formattedDate = ''
                  }
                }

                const hasDay = formattedDate.includes('日')

                return (
                  <article
                    id={String(items.length - (startIdxOfAll + index))} // 反向 ID，最新的在前
                    key={index}
                    className="flex flex-col gap-1 py-2 sm:flex-row sm:items-baseline sm:gap-2"
                  >
                    {formattedDate && (
                      <time
                        className={cn(
                          'text-text-secondary shrink-0 text-xs',
                          hasDay ? 'sm:w-16' : 'sm:w-8',
                        )}
                      >
                        {formattedDate}
                      </time>
                    )}
                    <MarkdownLite className="leading-5 sm:leading-6" content={item.description} />
                  </article>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
