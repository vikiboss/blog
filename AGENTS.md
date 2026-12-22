# AGENTS.md

This file provides guidance to Code Agent when working with code in this repository.

Viki 的个人博客，基于 vinext（Next.js App Router 兼容层）+ Vite + React 19 + Tailwind CSS v4 构建，部署在 Cloudflare Workers。纯 Markdown（不是 MDX）+ unified 生态处理内容。

## 开发命令

```bash
pnpm dev              # 生成 llms.txt 后启动 vite dev（端口 3000）
pnpm build            # 生成 llms.txt、OG 图片并构建生产版本
pnpm deploy           # 部署已构建产物到 Cloudflare Workers
pnpm type-check       # TypeScript 类型检查
pnpm lint             # ESLint 检查
pnpm format           # Prettier 格式化
pnpm test             # Vitest 测试
```

## 架构概览

### 配置

- `vite.config.ts` — Vite 配置入口：`vinext()`（含内联 `nextConfig`、React Compiler、KV 缓存适配器）、Cloudflare 插件、文章插件
- `cloudflare.config.ts` — Worker 名称、入口、KV 绑定与密钥声明
- `scripts/vite-plugin-posts.ts` — 提供 `virtual:posts` 虚拟模块，构建期读取 `posts/` 生成文章数据，开发时监听文章变更
- `scripts/generate-og-images.tsx` — 构建期用 `@vercel/og` 预生成 `public/og/*.png`
- `global.d.ts` — vinext 类型引用、虚拟模块与 CSS 模块声明
- 业务代码继续使用 `next/link`、`next/image`、`next/navigation`、`next/server` 等导入，由 vinext 提供兼容实现

### 渲染策略

- **文章数据** — 构建期通过 `virtual:posts` 注入，运行时不再读文件系统
- **OG 图片** — `scripts/generate-og-images.tsx` 构建时生成静态 PNG，路径 `/og/home.png`、`/og/<slug>.png`
- **RSS** — `app/rss/route.ts`、`app/thoughts/rss/route.ts` 等 Route Handler
- **Markdown 协商** — `proxy.ts` 将 `.md` 请求及 `Accept: text/markdown` 重写到 `/api/md/...`
- **API** — `app/api/` 下的 Route Handler（如内容搜索）
- **页面** — 大部分为 Server Components，仅交互部分使用 Client Components

### 内容与数据

- **文章** — `posts/{年份}/*.md`，Front Matter 必须包含 `title`、`date`、`excerpt`，可选 `tags`、`draft`、`top`、`top_image`；相关逻辑在 `lib/posts/`（`shared.ts` 同构逻辑、`node.ts` 构建期解析、`index.ts` 查询 API）
- **结构化数据** — `data/*.json`（碎碎念、Mio 说、大事记、友链、收藏夹等），通过 `lib/data.ts` 统一导出
- **站点配置** — `data/site.json` → `lib/config.ts` 组装
- **第三方集成** — `lib/integrations/`（GitHub、Bangumi、豆瓣、Steam 等）
- **工具函数** — `lib/utils/`

### 运行时存储

- Cloudflare KV 绑定通过 `cloudflare:workers` 的 `env` 访问
- `VINEXT_KV_CACHE` — vinext 数据缓存（`kvDataAdapter()`）
- `RATE_LIMIT` — 留言板提交限流

### Markdown 处理（`lib/markdown/`）

统一使用一条 unified 处理链，主要插件：

- `remark-gfm` + `remark-breaks` — GFM 语法 + 换行
- `remark-spoiler`（自定义）— `||text||` 剧透语法
- `remark-emoji-pack`（自定义）— 表情包语法
- `rehype-sanitize` — HTML 安全过滤
- `rehype-pretty-code` + Shiki JS 正则引擎 — 双主题代码高亮（one-light / one-dark-pro），避免 Workers 上的 WASM 动态编译
- `rehype-slug` + `rehype-autolink-headings` — 标题锚点
- `rehype-zoom-image`（自定义）— 图片缩放标记
- `rehype-external-links` — 外部链接 `target="_blank"`

核心 API：`parseMarkdown()`（短内容）、`parseArticle()`（文章）、`parseMessage()`（留言板）、`parseMarkdownBatch()`（批量）

### 组件组织

- **页面专属组件** — 内聚在对应路由的 `_components/` 子目录中（如 `app/game/_components/`），page.tsx 用相对路径 import（`./_components/xxx`）
- **公共组件** — 留在顶层 `components/`，用 `@/components/xxx` import
- **Server Actions** — `actions/` 目录
- `_components` 内部互引用 `./` 相对路径，引用公共模块用 `@/` alias

### 页面路由

首页 `/`、文章详情 `/[slug]`、文章归档 `/posts`、碎碎念 `/thoughts`、Mio 说 `/mio-says`、大事记 `/timeline`、友链 `/friends`、储物箱 `/collection`、书影音 `/library`、电子游戏 `/game`、岛读 `/reading`、话匣子 `/messages`、关于 `/about`、RSS `/rss`

## 代码规范

### 命名

- **文件** — `kebab-case`（`theme-toggle.tsx`）
- **导出组件** — `PascalCase`（`export function ThemeToggle`）
- **工具函数** — `camelCase`
- **常量** — `SCREAMING_SNAKE_CASE`

### 格式化

无分号、单引号、尾随逗号、`printWidth: 100`、`tabWidth: 2`（Prettier 配置在 `package.json` 中）

### 样式

- Tailwind CSS v4，CSS-first 配置（无 `tailwind.config.ts`），主题变量在 `app/styles/vars.css`
- 全局样式入口 `app/globals.css`，拆分为 `app/styles/` 下的子文件
- 类名合并使用 `cn()`，不用模板字符串

### 图标

SVG 图标集中在 `icons/` 目录，每个图标独立组件，必须支持 `className` prop，使用 `currentColor`

### 中文排版

遵循盘古之白：中英混排加空格、中数混排加空格、使用中文标点
