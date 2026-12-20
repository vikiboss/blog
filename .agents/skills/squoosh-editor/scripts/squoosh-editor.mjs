#!/usr/bin/env node

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

const EDITOR_URL = 'https://squoosh.app/editor'
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.bmp'])
const SMALL_OUTPUT_BYTES = 100_000
const SMALL_OUTPUT_QUALITY = 60

const CODECS = {
  avif: { label: 'AVIF', extension: '.avif' },
  browserJPEG: { label: 'Browser JPEG', extension: '.jpg' },
  browserPNG: { label: 'Browser PNG', extension: '.png' },
  jxl: { label: 'JPEG XL (beta)', extension: '.jxl' },
  mozJPEG: { label: 'MozJPEG', extension: '.jpg' },
  oxiPNG: { label: 'OxiPNG', extension: '.png' },
  qoi: { label: 'QOI', extension: '.qoi' },
  webP: { label: 'WebP', extension: '.webp' },
  wp2: { label: 'WebP v2 (unstable)', extension: '.wp2' },
}

const CODEC_ALIASES = {
  avif: 'avif',
  browserjpeg: 'browserJPEG',
  browserpng: 'browserPNG',
  jpegxl: 'jxl',
  jpegxlbeta: 'jxl',
  jxl: 'jxl',
  mozjpeg: 'mozJPEG',
  oxipng: 'oxiPNG',
  qoi: 'qoi',
  webp: 'webP',
  webpv2: 'wp2',
  webpv2unstable: 'wp2',
  wp2: 'wp2',
}

const normalizeName = (value) =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')

function resolveCodec(name) {
  const codec = CODEC_ALIASES[normalizeName(name)]
  if (!codec) {
    throw new Error(`不支持的 --codec：${name}。可用值：${Object.keys(CODECS).join(', ')}`)
  }
  return codec
}

const HELP = `操作 https://squoosh.app/editor：按 --codec 和 --set 处理图片，不预设编码器或质量参数。

用法：
  node squoosh-editor.mjs <图片或目录...> --out <输出目录> --codec <编码器> [--set <控件>=<值>...] [选项]
  node squoosh-editor.mjs <示例图片> --codec <编码器> --list-controls

编码器 --codec（也接受页面上的显示名）：
  avif, browserJPEG, browserPNG, jxl, mozJPEG, oxiPNG, qoi, webP, wp2

选项：
  -o, --out <目录>       输出目录（普通处理必填）
  --codec <编码器>         Squoosh 编码器（必填）
  --set <控件>=<值>        重复传入；按界面标签设置任意压缩控件
                         例：--set Quality=40 --set Effort=4 --set Lossless=true
  --settings <JSON文件>   以 JSON 对象批量提供控件初始值，再应用 --set
  --max-size <大小>       目标体积（如 1mb）；超过则自动逐步降低 Quality
                         小于 100000 bytes 时自动提到 Quality 60（无 --min-size）
  --list-controls         上传第一张并按 codec 展开高级设置，打印可用控件后退出
  --limit <数量>          只处理前 N 张待处理图片，便于试跑
  --overwrite            已有输出文件也重新编码
  --recursive            递归扫描输入目录
  --timeout <秒>          单次编码等待超时，默认 240
  --chrome <路径>         Chrome 可执行文件路径
  -h, --help             显示帮助

行为：
  - 无头 Chrome 通过 CDP 操作 Squoosh；图片仅在本地浏览器编码，不上传
  - 没有默认 Quality/Effort：未传的控件保持 Squoosh 页面默认值
  - 输出扩展名取决于 --codec（如 avif -> .avif、webP -> .webp、mozJPEG -> .jpg）
  - 输出目录默认跳过同名文件以支持续跑；换参数重跑请加 --overwrite
  - 依赖 Node.js 22+（内置 WebSocket）、已安装的 Chrome 与 Squoosh 站点网络
`

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function parseInteger(name, raw, min, max) {
  const value = Number(raw)
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} 需要是 ${min}–${max} 的整数，收到：${raw}`)
  }
  return value
}

function parseSize(name, raw) {
  const text = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
  const match = /^(\d+(?:\.\d+)?)(b|kb|kib|mb|mib|gb|gib)?$/.exec(text)
  if (!match) {
    throw new Error(`${name} 需要正数并可使用 b/kb/kib/mb/mib/gb/gib 单位（如 1mb），收到：${raw}`)
  }
  const multipliers = {
    b: 1,
    kb: 1000,
    kib: 1024,
    mb: 1_000_000,
    mib: 1_048_576,
    gb: 1_000_000_000,
    gib: 1_073_741_824,
  }
  const bytes = Math.floor(Number(match[1]) * multipliers[match[2] || 'b'])
  if (!Number.isFinite(bytes) || bytes < 1) {
    throw new Error(`${name} 必须大于 0 字节，收到：${raw}`)
  }
  return bytes
}

function parseAssignment(raw) {
  const rawText = String(raw ?? '')
  const equals = rawText.indexOf('=')
  if (equals <= 0) {
    throw new Error(`--set 需要写成 <控件>=<值>，收到：${rawText || '(空)'}`)
  }
  return { key: rawText.slice(0, equals).trim(), value: rawText.slice(equals + 1) }
}

function parseArgs(argv) {
  const opts = {
    out: null,
    codec: null,
    assignments: [],
    listControls: false,
    limit: null,
    overwrite: false,
    recursive: false,
    timeout: 240,
    maxSize: null,
    chrome: null,
    inputs: [],
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--') {
      opts.inputs.push(...argv.slice(i + 1))
      break
    }
    if (arg === '-h' || arg === '--help') {
      console.log(HELP)
      process.exit(0)
    }
    if (arg === '-o' || arg === '--out') {
      opts.out = argv[++i]
      if (!opts.out) throw new Error('--out 后面需要输出目录')
    } else if (arg === '--codec') {
      if (!argv[i + 1]) throw new Error('--codec 后面需要编码器名称')
      opts.codec = resolveCodec(argv[++i])
    } else if (arg === '--set') {
      opts.assignments.push(parseAssignment(argv[++i]))
    } else if (arg === '--settings') {
      const file = argv[++i]
      if (!file) throw new Error('--settings 后面需要 JSON 文件路径')
      let settings
      try {
        settings = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'))
      } catch (error) {
        throw new Error(`无法读取 --settings 文件 ${file}：${error.message}`)
      }
      if (!settings || Array.isArray(settings) || typeof settings !== 'object') {
        throw new Error('--settings 文件必须是控件名到值的 JSON 对象')
      }
      for (const [key, value] of Object.entries(settings)) {
        if (value !== null && typeof value === 'object') {
          throw new Error(`--settings 中的 ${key} 必须是字符串、数字或布尔值`)
        }
        opts.assignments.push({ key, value })
      }
    } else if (arg === '--list-controls') {
      opts.listControls = true
    } else if (arg === '--quality' || arg === '--effort') {
      throw new Error(`没有内置的 ${arg} 参数，请改用 --set Quality=... 或 --set Effort=...`)
    } else if (arg === '--limit') {
      opts.limit = parseInteger('--limit', argv[++i], 1, Number.MAX_SAFE_INTEGER)
    } else if (arg === '--overwrite') {
      opts.overwrite = true
    } else if (arg === '--recursive') {
      opts.recursive = true
    } else if (arg === '--timeout') {
      opts.timeout = parseInteger('--timeout', argv[++i], 1, 3600)
    } else if (arg === '--max-size') {
      opts.maxSize = parseSize('--max-size', argv[++i])
    } else if (arg === '--chrome') {
      opts.chrome = argv[++i]
      if (!opts.chrome) throw new Error('--chrome 后面需要 Chrome 可执行文件路径')
    } else if (arg.startsWith('-')) {
      throw new Error(`未知参数：${arg}\n\n${HELP}`)
    } else {
      opts.inputs.push(arg)
    }
  }

  if (!opts.codec) throw new Error(`缺少 --codec\n\n${HELP}`)
  if (!opts.listControls && !opts.out) throw new Error(`缺少 --out\n\n${HELP}`)
  if (!opts.inputs.length) throw new Error(`没有输入图片\n\n${HELP}`)
  return opts
}

function collectInputs(specs, recursive, excludedDir = null) {
  const files = new Map()
  const excludedDirs = excludedDir ? new Set([fs.realpathSync(excludedDir)]) : new Set()

  function addFile(file) {
    const abs = path.resolve(file)
    const stat = fs.statSync(abs)
    if (!stat.isFile()) throw new Error(`不是普通文件：${abs}`)
    const real = fs.realpathSync(abs)
    if (!files.has(real)) files.set(real, abs)
  }

  function walk(dir) {
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (recursive && !excludedDirs.has(fs.realpathSync(full))) walk(full)
      } else if (entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        addFile(full)
      }
    }
  }

  for (const spec of specs) {
    const abs = path.resolve(spec)
    const stat = fs.statSync(abs)
    if (stat.isDirectory()) {
      if (excludedDirs.has(fs.realpathSync(abs))) {
        throw new Error(`输入目录不能是输出目录：${abs}`)
      }
      walk(abs)
    } else {
      addFile(abs)
    }
  }

  return [...files.values()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
}

function buildJobs(inputs, outDir, opts) {
  const jobs = []
  const skipped = []
  const targets = new Map()
  const extension = CODECS[opts.codec].extension

  for (const input of inputs) {
    const outName = `${path.parse(input).name}${extension}`
    const target = path.resolve(outDir, outName)
    if (target === path.resolve(input)) {
      throw new Error(`输出会覆盖源文件：${input}；请换一个输出目录`)
    }

    const key = target.toLowerCase()
    if (targets.has(key) && targets.get(key) !== input) {
      throw new Error(`输入文件主名冲突：${targets.get(key)} 与 ${input} 都会输出 ${outName}`)
    }
    targets.set(key, input)

    if (fs.existsSync(target)) {
      const stat = fs.statSync(target)
      if (!stat.isFile()) throw new Error(`输出路径已存在但不是文件：${target}`)
      if (!opts.overwrite) {
        skipped.push({ input, target })
        continue
      }
    }

    jobs.push({ input, outName, target, sourceBytes: fs.statSync(input).size })
  }

  return { jobs, skipped }
}

function resolveChrome(explicit) {
  const localAppData = process.env.LOCALAPPDATA
  const candidates = [
    explicit,
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    localAppData && path.join(localAppData, 'Google/Chrome/Application/chrome.exe'),
    localAppData && path.join(localAppData, 'Chromium/Application/chrome.exe'),
  ].filter(Boolean)

  for (const candidate of candidates) {
    try {
      if (fs.statSync(candidate).isFile()) return candidate
    } catch {}
  }

  throw new Error('找不到 Chrome。请用 --chrome <路径> 指定，或设置 CHROME_PATH 环境变量。')
}

class BrowserSession {
  constructor(chromePath, commandTimeoutMs = 60000) {
    this.chromePath = chromePath
    this.commandTimeoutMs = commandTimeoutMs
    this.proc = null
    this.socket = null
    this.profileDir = null
    this.nextId = 0
    this.pending = new Map()
    this.closed = false
    this.stderrTail = ''
  }

  async start() {
    if (typeof WebSocket !== 'function' || typeof fetch !== 'function') {
      throw new Error('本脚本需要 Node.js 22+（内置 WebSocket 与 fetch）')
    }

    this.profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'squoosh-avif-'))
    const args = [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-crash-reporter',
      '--no-first-run',
      '--disable-background-networking',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--window-size=1440,1000',
      '--remote-debugging-port=0',
      `--user-data-dir=${this.profileDir}`,
      '--js-flags=--max-old-space-size=8192',
      'about:blank',
    ]

    this.proc = spawn(this.chromePath, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
    })

    const browserWsUrl = await new Promise((resolve, reject) => {
      let settled = false
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        reject(new Error(`Chrome 启动超时\n${this.stderrTail.slice(-2000)}`))
      }, 30000)

      const fail = (error) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        reject(error)
      }

      this.proc.once('error', (error) => fail(new Error(`无法启动 Chrome：${error.message}`)))
      this.proc.once('exit', (code, signal) => {
        if (!settled) {
          fail(
            new Error(
              `Chrome 提前退出（code=${code}, signal=${signal}）\n${this.stderrTail.slice(-2000)}`,
            ),
          )
        }
      })
      this.proc.stderr.on('data', (chunk) => {
        this.stderrTail = (this.stderrTail + chunk.toString()).slice(-12000)
        if (settled) return
        const match = this.stderrTail.match(/DevTools listening on (ws:\/\/[^\s]+)/)
        if (!match) return
        settled = true
        clearTimeout(timer)
        resolve(match[1])
      })
    })

    const port = new URL(browserWsUrl).port
    let target = null
    let lastError = null
    for (let attempt = 0; attempt < 50 && !target; attempt += 1) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
          method: 'PUT',
        })
        if (response.ok) target = await response.json()
        else lastError = new Error(`/json/new 返回 ${response.status}`)
      } catch (error) {
        lastError = error
      }
      if (!target) await sleep(100)
    }
    if (!target) {
      throw new Error(`无法创建 Chrome 标签页：${lastError?.message ?? '未知错误'}`)
    }

    this.socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      this.socket.addEventListener('open', resolve, { once: true })
      this.socket.addEventListener('error', () => reject(new Error('无法连接 Chrome DevTools')), {
        once: true,
      })
    })
    this.socket.addEventListener('message', (event) => this.handleMessage(event))
    this.socket.addEventListener('close', () => {
      this.closed = true
      for (const pending of this.pending.values()) {
        pending.reject(new Error('Chrome DevTools 连接已关闭'))
      }
      this.pending.clear()
    })

    await this.send('Page.enable')
    await this.send('Runtime.enable')
    await this.send('DOM.enable')
    await this.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    })
  }

  handleMessage(event) {
    let message
    try {
      message = JSON.parse(event.data)
    } catch {
      return
    }

    if (typeof message.id === 'number') {
      const pending = this.pending.get(message.id)
      if (!pending) return
      this.pending.delete(message.id)
      clearTimeout(pending.timer)
      if (message.error) pending.reject(new Error(JSON.stringify(message.error)))
      else pending.resolve(message.result)
      return
    }
  }

  send(method, params = {}) {
    if (this.closed || !this.socket) {
      return Promise.reject(new Error(`DevTools 连接不可用：${method}`))
    }
    return new Promise((resolve, reject) => {
      const id = ++this.nextId
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`DevTools 命令超时：${method}`))
      }, this.commandTimeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      try {
        this.socket.send(JSON.stringify({ id, method, params }))
      } catch (error) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(error)
      }
    })
  }

  async evaluate(fn, ...args) {
    const expression =
      typeof fn === 'string'
        ? fn
        : `(${fn.toString()})(${args.map((arg) => JSON.stringify(arg) ?? 'undefined').join(',')})`
    const response = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    })
    if (response.exceptionDetails) {
      const description =
        response.exceptionDetails.exception?.description ??
        response.exceptionDetails.text ??
        '页面脚本执行失败'
      throw new Error(description.split('\n')[0])
    }
    return response.result?.value
  }

  async waitFor(check, timeoutMs, description, intervalMs = 100) {
    const deadline = Date.now() + timeoutMs
    let lastError = null
    while (Date.now() < deadline) {
      try {
        if (await check()) return
      } catch (error) {
        lastError = error
      }
      await sleep(intervalMs)
    }
    const detail = lastError ? `；最后错误：${lastError.message}` : ''
    throw new Error(`等待超时：${description}${detail}`)
  }

  async setFileInput(file) {
    const response = await this.send('Runtime.evaluate', {
      expression: "document.querySelector('input[type=file]')",
      returnByValue: false,
    })
    if (response.exceptionDetails || !response.result?.objectId) {
      throw new Error('找不到文件输入框')
    }
    await this.send('DOM.setFileInputFiles', {
      files: [file],
      objectId: response.result.objectId,
    })
  }

  async close() {
    try {
      this.socket?.close()
    } catch {}
    this.socket = null
    this.closed = true

    const proc = this.proc
    if (proc && proc.exitCode === null && proc.signalCode === null) {
      const exited = new Promise((resolve) => proc.once('exit', resolve))
      try {
        proc.kill('SIGTERM')
      } catch {}
      await Promise.race([exited, sleep(3000)])
      if (proc.exitCode === null && proc.signalCode === null) {
        try {
          proc.kill('SIGKILL')
        } catch {}
        await Promise.race([exited, sleep(1000)])
      }
    }

    if (this.profileDir) {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        try {
          fs.rmSync(this.profileDir, { recursive: true, force: true, maxRetries: 2 })
          break
        } catch {
          await sleep(200)
        }
      }
    }
  }
}

async function getOutputLinkState(browser) {
  return await browser.evaluate(() => {
    const links = [...document.querySelectorAll('a[download]')]
      .filter((a) => a.href.startsWith('blob:') && a.getBoundingClientRect().x > innerWidth / 2)
      .sort((a, b) => b.getBoundingClientRect().x - a.getBoundingClientRect().x)
    const link = links[0]
    return link ? { href: link.href, download: link.download } : null
  })
}

async function waitForNewOutput(browser, previousHref, timeoutMs, description) {
  await browser.waitFor(
    async () => {
      const state = await getOutputLinkState(browser)
      return Boolean(state && state.href !== previousHref)
    },
    timeoutMs,
    description,
  )
  return await getOutputLinkState(browser)
}

async function getOutputBytes(browser, expectedHref) {
  return await browser.evaluate(async (expectedHref) => {
    const links = [...document.querySelectorAll('a[download]')]
      .filter((a) => a.href.startsWith('blob:') && a.getBoundingClientRect().x > innerWidth / 2)
      .sort((a, b) => b.getBoundingClientRect().x - a.getBoundingClientRect().x)
    const link = links[0]
    if (!link) throw new Error('找不到 Squoosh 输出下载链接')
    if (link.href !== expectedHref) throw new Error('输出链接已变化，结果可能过期')
    const response = await fetch(link.href)
    if (!response.ok) throw new Error(`读取输出 Blob 失败：${response.status}`)
    return (await response.arrayBuffer()).byteLength
  }, expectedHref)
}

async function readQualityControl(browser) {
  return await browser.evaluate(() => {
    const vis = (el) => Boolean(el.offsetWidth || el.offsetHeight)
    const norm = (value) =>
      String(value)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
    const label = [...document.querySelectorAll('label')]
      .filter((candidate) => vis(candidate) && candidate.getBoundingClientRect().x > innerWidth / 2)
      .find((candidate) => norm(candidate.innerText.split(':')[0]) === 'quality')
    if (!label) return null
    const input =
      label.querySelector('input[type=range]') || label.querySelector('input[type=number]')
    if (!input) return null
    return {
      value: Number(input.value),
      min: input.min === '' ? 0 : Number(input.min),
      max: input.max === '' ? 100 : Number(input.max),
    }
  })
}

async function tuneQualityForSize(browser, state, opts, timeoutMs) {
  if (opts.maxSize === null) return { state, quality: null }

  const control = await readQualityControl(browser)
  if (!control) {
    throw new Error('--max-size 需要当前编码器提供 Quality 控件')
  }

  let currentQuality = control.value
  let currentSize = await getOutputBytes(browser, state.href)
  console.log(`  SIZE ${currentSize} bytes，Quality ${currentQuality}`)

  // 体积过小时提升清晰度；未设置 --min-size，固定使用 100000 bytes / Quality 60。
  if (
    currentSize < SMALL_OUTPUT_BYTES &&
    currentQuality < SMALL_OUTPUT_QUALITY &&
    SMALL_OUTPUT_QUALITY <= control.max
  ) {
    const previousQuality = currentQuality
    const result = await applySetting(browser, {
      key: 'Quality',
      value: String(SMALL_OUTPUT_QUALITY),
    })
    if (result.changed) {
      state = await waitForNewOutput(
        browser,
        state.href,
        timeoutMs,
        `小文件提升 Quality 到 ${SMALL_OUTPUT_QUALITY} 后的编码完成`,
      )
      currentQuality = Number(result.actual)
      currentSize = await getOutputBytes(browser, state.href)
      console.log(
        `  SMALL < ${SMALL_OUTPUT_BYTES} bytes：Quality ${previousQuality} -> ${currentQuality}，输出 ${currentSize} bytes`,
      )
    }
  }

  // 超过 max size 时按固定步长降低 Quality，直到达标或用尽 Quality 下界。
  while (currentSize > opts.maxSize) {
    if (currentQuality <= control.min) {
      throw new Error(
        `Quality 已到最小值 ${control.min}，输出仍为 ${currentSize} bytes，超过 --max-size ${opts.maxSize}`,
      )
    }
    const defaultStep = control.max <= 1 ? 0.05 : 5
    let next = Math.max(control.min, Number((currentQuality - defaultStep).toFixed(4)))
    if (next >= currentQuality) next = control.min
    const previousQuality = currentQuality
    const result = await applySetting(browser, { key: 'Quality', value: String(next) })
    if (!result.changed) {
      throw new Error(`无法降低 Quality（当前 ${previousQuality}，目标 ${next}）`)
    }
    state = await waitForNewOutput(
      browser,
      state.href,
      timeoutMs,
      `体积优化 Quality ${previousQuality} -> ${result.actual} 编码完成（可适当调大 --timeout）`,
    )
    currentQuality = Number(result.actual)
    currentSize = await getOutputBytes(browser, state.href)
    console.log(`  SHRINK ${currentSize} bytes，Quality ${previousQuality} -> ${currentQuality}`)
  }

  console.log(`  SIZE ${currentSize} bytes <= ${opts.maxSize}，Quality ${currentQuality}`)
  return { state, quality: currentQuality }
}

async function openAdvancedSettings(browser) {
  await browser.evaluate(() => {
    const vis = (el) => Boolean(el.offsetWidth || el.offsetHeight)
    const label = [...document.querySelectorAll('label')]
      .filter(
        (candidate) =>
          vis(candidate) &&
          candidate.getBoundingClientRect().x > innerWidth / 2 &&
          candidate.innerText.trim().startsWith('Advanced settings'),
      )
      .sort((a, b) => b.getBoundingClientRect().x - a.getBoundingClientRect().x)[0]
    if (!label) return
    const checkbox = label.querySelector('input[type=checkbox]')
    if (checkbox && !checkbox.checked) checkbox.click()
  })
  await sleep(250)
}

async function prepareEditor(browser, input, codec, timeoutMs) {
  await browser.send('Page.navigate', { url: EDITOR_URL })
  await browser.waitFor(
    async () =>
      await browser.evaluate(() => {
        return (
          location.origin === 'https://squoosh.app' &&
          Boolean(document.querySelector('input[type=file]')) &&
          document.body.innerText.includes('Drop')
        )
      }),
    30000,
    'Squoosh 首页加载',
  )

  await browser.setFileInput(input)
  await browser.waitFor(
    async () =>
      await browser.evaluate((name) => {
        const vis = (el) => Boolean(el.offsetWidth || el.offsetHeight)
        return (
          location.pathname === '/editor' &&
          [...document.querySelectorAll('select')].filter(vis).length >= 2 &&
          document.body.innerText.includes(name)
        )
      }, path.basename(input)),
    45000,
    '图片载入 Squoosh 编辑器',
  )

  // The right-hand output starts as MozJPEG. Let its fast initial encode finish
  // so its old blob URL can never be mistaken for the requested codec's output.
  await browser.waitFor(
    async () => Boolean(await getOutputLinkState(browser)),
    30000,
    '默认输出编码完成',
  )
  const previous = await getOutputLinkState(browser)

  const previousCodec = await browser.evaluate((requestedCodec) => {
    const vis = (el) => Boolean(el.offsetWidth || el.offsetHeight)
    const select = [...document.querySelectorAll('select')]
      .filter(vis)
      .sort((a, b) => b.getBoundingClientRect().x - a.getBoundingClientRect().x)[0]
    if (!select) throw new Error('找不到输出编码下拉框')
    if (![...select.options].some((option) => option.value === requestedCodec)) {
      throw new Error(`Squoosh 当前没有 ${requestedCodec} 编码器`)
    }
    const before = select.value
    if (before !== requestedCodec) {
      select.value = requestedCodec
      select.dispatchEvent(new Event('input', { bubbles: true }))
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }
    return before
  }, codec)

  if (previousCodec !== codec) {
    await waitForNewOutput(
      browser,
      previous.href,
      timeoutMs,
      `${codec} 默认参数编码完成（可适当调大 --timeout）`,
    )
  }

  return await getOutputLinkState(browser)
}

async function applySetting(browser, assignment) {
  const key = String(assignment.key ?? '').trim()
  if (!key) throw new Error('控件名不能为空')
  const keyNorm = normalizeName(key)

  await browser.waitFor(
    async () =>
      await browser.evaluate((expectedKey) => {
        const vis = (el) => Boolean(el.offsetWidth || el.offsetHeight)
        const norm = (value) =>
          String(value)
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '')
        return [...document.querySelectorAll('label')]
          .filter((label) => vis(label) && label.getBoundingClientRect().x > innerWidth / 2)
          .some((label) => {
            const checkbox = label.querySelector('input[type=checkbox]')
            return (
              norm(label.innerText.split(':')[0]) === expectedKey ||
              (Boolean(checkbox?.name) && norm(checkbox.name) === expectedKey)
            )
          })
      }, keyNorm),
    3000,
    `控件「${key}」出现`,
  )

  return await browser.evaluate(
    (expectedKey, rawValue) => {
      const vis = (el) => Boolean(el.offsetWidth || el.offsetHeight)
      const norm = (value) =>
        String(value)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '')
      const label = [...document.querySelectorAll('label')]
        .filter(
          (candidate) => vis(candidate) && candidate.getBoundingClientRect().x > innerWidth / 2,
        )
        .find((candidate) => {
          const checkbox = candidate.querySelector('input[type=checkbox]')
          return (
            norm(candidate.innerText.split(':')[0]) === expectedKey ||
            (Boolean(checkbox?.name) && norm(checkbox.name) === expectedKey)
          )
        })
      if (!label) throw new Error(`找不到控件：${expectedKey}`)

      const name = label.innerText.split(':')[0].split('\n')[0].trim().replace(/\s+/g, ' ')
      const checkbox = label.querySelector('input[type=checkbox]')
      if (checkbox) {
        const lower = String(rawValue).trim().toLowerCase()
        const truthy = ['true', '1', 'on', 'yes'].includes(lower)
        const falsy = ['false', '0', 'off', 'no'].includes(lower)
        if (!truthy && !falsy) {
          throw new Error(`${name} 是复选框，值应为 true 或 false，收到：${rawValue}`)
        }
        const before = checkbox.checked
        const desired = truthy
        if (before !== desired) checkbox.click()
        return {
          kind: 'checkbox',
          name,
          before,
          requested: String(desired),
          actual: String(checkbox.checked),
          changed: before !== checkbox.checked,
        }
      }

      const input =
        label.querySelector('input[type=range]') || label.querySelector('input[type=number]')
      if (input) {
        const numeric = Number(rawValue)
        if (String(rawValue).trim() === '' || !Number.isFinite(numeric)) {
          throw new Error(`${name} 需要数字，收到：${rawValue}`)
        }
        const min = input.min === '' ? -Infinity : Number(input.min)
        const max = input.max === '' ? Infinity : Number(input.max)
        if (numeric < min || numeric > max) {
          throw new Error(
            `${name} 的范围是 ${input.min || '-∞'}–${input.max || '∞'}，收到：${rawValue}`,
          )
        }
        const before = input.value
        if (Number(before) !== numeric) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
          setter.call(input, String(rawValue))
          input.dispatchEvent(new Event('input', { bubbles: true }))
          input.dispatchEvent(new Event('change', { bubbles: true }))
        }
        if (Number(input.value) !== numeric) {
          throw new Error(`${name} 设置后是 ${input.value}，不是 ${numeric}`)
        }
        return {
          kind: input.type,
          name,
          before,
          requested: String(numeric),
          actual: input.value,
          changed: before !== input.value,
        }
      }

      const select = label.querySelector('select')
      if (select) {
        const wanted = String(rawValue).trim()
        const option =
          [...select.options].find((candidate) => candidate.value === wanted) ||
          [...select.options].find((candidate) => norm(candidate.text) === norm(wanted))
        if (!option) {
          throw new Error(
            `${name} 的值 ${wanted} 无效；可选：${[...select.options]
              .map((candidate) => `${candidate.text} (${candidate.value})`)
              .join(', ')}`,
          )
        }
        const before = select.value
        if (before !== option.value) {
          select.value = option.value
          select.dispatchEvent(new Event('input', { bubbles: true }))
          select.dispatchEvent(new Event('change', { bubbles: true }))
        }
        return {
          kind: 'select',
          name,
          before,
          requested: wanted,
          actual: select.options[select.selectedIndex]?.text ?? option.text,
          changed: before !== select.value,
        }
      }

      throw new Error(`控件「${name}」不是当前脚本支持的表单类型`)
    },
    keyNorm,
    assignment.value,
  )
}

async function applyAssignments(browser, assignments, initialState, timeoutMs, log = console.log) {
  let state = initialState
  const applied = []

  for (const assignment of assignments) {
    const result = await applySetting(browser, assignment)
    log(
      `  SET ${result.name} = ${result.actual}${result.changed ? '（已改变，等待编码）' : '（已是该值）'}`,
    )
    if (result.changed) {
      state = await waitForNewOutput(
        browser,
        state.href,
        timeoutMs,
        `${result.name} 调整后的编码完成（可适当调大 --timeout）`,
      )
    }
    applied.push(result)
  }

  return { state, applied }
}

async function collectControls(browser) {
  return await browser.evaluate(() => {
    const vis = (el) => Boolean(el.offsetWidth || el.offsetHeight)
    const labels = [...document.querySelectorAll('label')].filter(
      (label) => vis(label) && label.getBoundingClientRect().x > innerWidth / 2,
    )
    const seen = new Set()
    const controls = []

    for (const label of labels) {
      const text = label.innerText.trim()
      if (text.startsWith('Advanced settings')) continue
      const name = text.split(':')[0].split('\n')[0].trim().replace(/\s+/g, ' ')
      if (!name || seen.has(name)) continue
      seen.add(name)

      const checkbox = label.querySelector('input[type=checkbox]')
      const range = label.querySelector('input[type=range]')
      const number = label.querySelector('input[type=number]')
      const select = label.querySelector('select')

      if (checkbox) {
        controls.push({
          name,
          type: 'checkbox',
          value: checkbox.checked,
          ...(checkbox.name ? { inputName: checkbox.name } : {}),
        })
      } else if (range) {
        controls.push({
          name,
          type: 'range',
          value: range.value,
          min: range.min,
          max: range.max,
          step: range.step,
        })
      } else if (number) {
        controls.push({
          name,
          type: 'number',
          value: number.value,
          ...(number.min ? { min: number.min } : {}),
          ...(number.max ? { max: number.max } : {}),
        })
      } else if (select) {
        controls.push({
          name,
          type: 'select',
          value: select.value,
          options: [...select.options].map((option) => ({
            value: option.value,
            label: option.text,
          })),
        })
      }
    }

    return controls
  })
}

async function inspectControls(browser, input, opts) {
  const link = await prepareEditor(browser, input, opts.codec, opts.timeout * 1000)
  await openAdvancedSettings(browser)
  if (opts.assignments.length) {
    await applyAssignments(browser, opts.assignments, link, opts.timeout * 1000, console.error)
  }
  const controls = await collectControls(browser)
  console.log(
    JSON.stringify(
      {
        codec: opts.codec,
        label: CODECS[opts.codec].label,
        output: link.download,
        controls,
      },
      null,
      2,
    ),
  )
}

async function processJob(browser, job, opts) {
  const started = Date.now()
  const timeoutMs = opts.timeout * 1000
  const link = await prepareEditor(browser, job.input, opts.codec, timeoutMs)

  if (path.extname(link.download).toLowerCase() !== CODECS[opts.codec].extension) {
    throw new Error(
      `输出扩展名不符合预期：期望 ${CODECS[opts.codec].extension}，页面给出 ${link.download}`,
    )
  }

  await openAdvancedSettings(browser)
  let { state } = await applyAssignments(browser, opts.assignments, link, timeoutMs)
  const tuned = await tuneQualityForSize(browser, state, opts, timeoutMs)
  state = tuned.state

  const payload = await browser.evaluate(async (expectedHref) => {
    const links = [...document.querySelectorAll('a[download]')]
      .filter((a) => a.href.startsWith('blob:') && a.getBoundingClientRect().x > innerWidth / 2)
      .sort((a, b) => b.getBoundingClientRect().x - a.getBoundingClientRect().x)
    const link = links[0]
    if (!link) throw new Error('找不到 Squoosh 输出下载链接')
    if (link.href !== expectedHref) throw new Error('输出链接已变化，结果可能过期')
    const response = await fetch(link.href)
    if (!response.ok) throw new Error(`读取输出 Blob 失败：${response.status}`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    let binary = ''
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
    }
    return { base64: btoa(binary), size: bytes.length }
  }, state.href)

  const output = Buffer.from(payload.base64, 'base64')
  if (output.length !== payload.size) throw new Error('读取到的输出数据长度不一致')
  if (!output.length) throw new Error('Squoosh 返回了空文件')

  const tmp = path.join(path.dirname(job.target), `.${job.outName}.${process.pid}.tmp`)
  await fsp.writeFile(tmp, output)
  await fsp.rename(tmp, job.target)

  return {
    outputBytes: output.length,
    elapsedSec: (Date.now() - started) / 1000,
    quality: tuned.quality,
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))

  if (opts.listControls) {
    const inputs = collectInputs(opts.inputs, opts.recursive)
    const browser = new BrowserSession(resolveChrome(opts.chrome))
    await browser.start()
    const killOnExit = () => {
      try {
        if (browser.proc && browser.proc.exitCode === null) browser.proc.kill('SIGKILL')
      } catch {}
    }
    process.once('exit', killOnExit)
    try {
      await inspectControls(browser, inputs[0], opts)
    } finally {
      await browser.close()
      process.removeListener('exit', killOnExit)
    }
    return
  }

  const outDir = path.resolve(opts.out)
  fs.mkdirSync(outDir, { recursive: true })
  if (!fs.statSync(outDir).isDirectory()) throw new Error(`输出路径不是目录：${outDir}`)

  const inputs = collectInputs(opts.inputs, opts.recursive, outDir)
  const { jobs: allJobs, skipped } = buildJobs(inputs, outDir, opts)
  const jobs = allJobs.slice(0, opts.limit ?? allJobs.length)

  console.log(
    `编码器 ${opts.codec}；输入 ${inputs.length} 张；跳过已有输出 ${skipped.length} 张；待处理 ${allJobs.length} 张；本次处理 ${jobs.length} 张。`,
  )
  if (!jobs.length) return

  const browser = new BrowserSession(resolveChrome(opts.chrome))
  await browser.start()
  const results = []
  const failures = []

  const killOnExit = () => {
    try {
      if (browser.proc && browser.proc.exitCode === null) browser.proc.kill('SIGKILL')
    } catch {}
  }
  process.once('exit', killOnExit)

  try {
    for (let i = 0; i < jobs.length; i += 1) {
      const job = jobs[i]
      console.log(`[${i + 1}/${jobs.length}] ${path.basename(job.input)} -> ${job.outName}`)
      let succeeded = false
      let lastError = null

      for (let attempt = 1; attempt <= 2 && !succeeded; attempt += 1) {
        try {
          const result = await processJob(browser, job, opts)
          results.push({ ...job, ...result })
          console.log(
            `  OK ${result.outputBytes} bytes，${result.elapsedSec.toFixed(1)}s${result.quality === null ? '' : `，Quality ${result.quality}`}`,
          )
          succeeded = true
        } catch (error) {
          lastError = error
          console.error(`  第 ${attempt} 次失败：${error.message}`)
          if (attempt === 1) await sleep(500)
        }
      }

      if (!succeeded) failures.push({ input: job.input, message: lastError.message })
    }
  } finally {
    await browser.close()
    process.removeListener('exit', killOnExit)
  }

  const inputBytes = results.reduce((sum, result) => sum + result.sourceBytes, 0)
  const outputBytes = results.reduce((sum, result) => sum + result.outputBytes, 0)
  const changePercent = inputBytes > 0 ? ((outputBytes / inputBytes - 1) * 100).toFixed(1) : '0.0'
  console.log(
    `完成：成功 ${results.length}，跳过 ${skipped.length}，失败 ${failures.length}；输入 ${inputBytes} bytes -> 输出 ${outputBytes} bytes，体积变化 ${Number(changePercent) > 0 ? '+' : ''}${changePercent}%。`,
  )

  if (failures.length) {
    for (const failure of failures) console.error(`失败：${failure.input}：${failure.message}`)
    process.exitCode = 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`错误：${error.message}`)
    process.exitCode = 1
  })
}

export {
  BrowserSession,
  CODECS,
  applyAssignments,
  applySetting,
  collectControls,
  getOutputLinkState,
  getOutputBytes,
  inspectControls,
  openAdvancedSettings,
  prepareEditor,
  processJob,
  readQualityControl,
  resolveChrome,
  tuneQualityForSize,
  waitForNewOutput,
}
