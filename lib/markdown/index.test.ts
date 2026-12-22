// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  cleanMarkdownContent,
  parseArticle,
  parseMarkdown,
  parseMarkdownBatch,
  parseMessage,
  truncateText,
} from './index'

describe('parseMarkdown', () => {
  it('空内容返回空字符串', async () => {
    await expect(parseMarkdown('')).resolves.toBe('')
    await expect(parseMarkdown('   \n\t ')).resolves.toBe('')
  })

  it('解析基础段落与换行', async () => {
    const html = await parseMarkdown('第一行\n第二行')

    expect(html).toContain('<p>第一行<br>')
    expect(html).toContain('第二行</p>')
  })

  it('解析剧透语法', async () => {
    const html = await parseMarkdown('||秘密||')

    expect(html).toContain('<span class="spoiler"')
    expect(html).toContain('>秘密</span>')
  })

  it('解析 GFM 表格', async () => {
    const html = await parseMarkdown('| A | B |\n| - | - |\n| 1 | 2 |')

    expect(html).toContain('<table>')
    expect(html).toContain('<th>A</th>')
    expect(html).toContain('<td>1</td>')
  })

  it('为外部链接添加 target 与 rel，内部链接仅添加 link 类名', async () => {
    const external = await parseMarkdown('[外部](https://example.com)')
    const internal = await parseMarkdown('[关于](/about)')

    expect(external).toContain('target="_blank"')
    expect(external).toContain('rel="noopener noreferrer"')
    expect(external).toContain('class="link external"')
    expect(internal).toContain('class="link"')
    expect(internal).not.toContain('target="_blank"')
  })

  it('为标题生成锚点 id 与自链接', async () => {
    const html = await parseMarkdown('## 二级标题')

    expect(html).toContain('<h2 id="二级标题">')
    expect(html).toContain('class="heading-anchor link"')
    expect(html).toContain('href="#二级标题"')
  })

  it('为独立图片生成 figure 与 figcaption，并添加缩放与视差标记', async () => {
    const html = await parseMarkdown('![图片说明](/cover.png)')

    expect(html).toContain('<figure class="image-figure">')
    expect(html).toContain('data-zoomable')
    expect(html).toContain('data-parallax')
    expect(html).toContain('<figcaption class="image-caption">图片说明</figcaption>')
  })

  it('行内图片降级为 span 说明文字', async () => {
    const html = await parseMarkdown('前文 ![图片说明](/cover.png) 后文')

    expect(html).not.toContain('<figure')
    expect(html).toContain('<span class="image-caption">图片说明</span>')
  })

  it('解析图片表情包与文字表情包', async () => {
    const imageHtml = await parseMarkdown(':face_666:')
    const textHtml = await parseMarkdown(':kaomoji_开心:')

    expect(imageHtml).toContain('<img class="emoji"')
    expect(imageHtml).toContain('alt="666"')
    expect(textHtml).toContain('(´▽`)')
  })

  it('未知表情包保留原文', async () => {
    const html = await parseMarkdown(':unknown_表情:')

    expect(html).toContain(':unknown_表情:')
  })

  it('过滤不安全的 HTML 标签', async () => {
    const html = await parseMarkdown('<script>alert(1)</script>安全内容')

    expect(html).not.toContain('<script')
    expect(html).toContain('安全内容')
  })

  it('代码块使用双主题高亮', async () => {
    const html = await parseMarkdown('```js\nconst a = 1\n```')

    expect(html).toContain('data-rehype-pretty-code-figure')
    expect(html).toContain('data-language="js"')
    expect(html).toContain('data-theme="one-light one-dark-pro"')
    expect(html).toContain('--shiki-light')
  })
})

describe('parseArticle / parseMessage / parseMarkdownBatch', () => {
  it('parseArticle 与 parseMessage 空内容返回空字符串', async () => {
    await expect(parseArticle('')).resolves.toBe('')
    await expect(parseMessage('  ')).resolves.toBe('')
  })

  it('parseArticle 与 parseMessage 输出 HTML', async () => {
    const article = await parseArticle('## 标题\n\n内容')
    const message = await parseMessage('||剧透|| 和 :kaomoji_开心:')

    expect(article).toContain('<h2 id="标题">')
    expect(message).toContain('class="spoiler"')
    expect(message).toContain('(´▽`)')
  })

  it('parseMarkdownBatch 保持顺序并逐个处理', async () => {
    const result = await parseMarkdownBatch(['第一段', '', '**第三段**'])

    expect(result).toHaveLength(3)
    expect(result[0]).toContain('第一段')
    expect(result[1]).toBe('')
    expect(result[2]).toContain('<strong>第三段</strong>')
  })
})

describe('cleanMarkdownContent', () => {
  it('移除 Markdown 语法并隐藏代码块内容', () => {
    const cleaned = cleanMarkdownContent(
      '# 标题\n\n**粗体** [链接](https://example.com)\n\n```js\nconst a = 1\n```',
    )

    expect(cleaned).toContain('标题')
    expect(cleaned).toContain('粗体')
    expect(cleaned).toContain('链接')
    expect(cleaned).not.toContain('**')
    expect(cleaned).not.toContain('const a = 1')
  })
})

describe('truncateText', () => {
  it('未超过长度时原样返回', () => {
    expect(truncateText('abc', 5)).toBe('abc')
  })

  it('超过长度时按字符截断并追加省略号', () => {
    expect(truncateText('一二三四五六七八九十', 4)).toBe('一二三四...')
  })

  it('按 Unicode 码点截断，不拆分 emoji', () => {
    expect(truncateText('😀😃😄😁', 2)).toBe('😀😃...')
  })
})
