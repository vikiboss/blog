---
name: squoosh-editor
description: 用无头 Chrome 操作 Squoosh 网页图片编辑器，按调用者指定的编码器和控件值处理图片。适用于任意 Squoosh 编辑操作，包括 AVIF、WebP、MozJPEG、Browser JPEG、JPEG XL、OxiPNG、QOI、WebP v2 等编码器，以及 Quality、Effort、Lossless、Resize、Reduce palette 和高级选项。支持 --max-size 自动调整 Quality 到目标体积，并在小文件时按 100KB / Quality 60 规则提升；不预设编码器、Quality 或 Effort。
license: MIT
---

# Squoosh 编辑器自动化

通过无头 Chrome 操作 <https://squoosh.app/editor>，让 Squoosh 在本地浏览器中处理图片，再把输出 Blob 保存为文件。图片不会上传到服务器。

脚本：`scripts/squoosh-editor.mjs`（相对本 skill 目录）。

这个 skill 不替用户预设参数：`--codec` 必填，Quality、Effort 等控件全部通过 `--set` 显式传入；没传的控件保持 Squoosh 页面当时的默认值。

## 何时使用

- 用户要求用 Squoosh 编辑、压缩或转换图片
- 编码器不限于 AVIF：WebP、MozJPEG、Browser JPEG、JPEG XL、OxiPNG、Browser PNG、QOI、WebP v2 都可用
- 要批量应用同一组界面参数，或需要自动打开高级选项、调整尺寸 / 调色板
- 不想手动上传、设置、等待、下载

## 快速使用

在博客仓库根目录运行：

```bash
# 下面的 Quality / Effort 只是示例值，不是默认值
node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/photo.jpg --out ~/Downloads/已处理 \
  --codec avif --set Quality=40 --set Effort=4

# 目标体积自适应：先以 40/4 为基线；初始输出 > 1mb 自动降 Quality，
# 初始输出 < 100000 bytes 时固定提到 Quality 60
node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/photo.jpg --out ~/Downloads/已处理 \
  --codec avif --set Quality=40 --set Effort=4 --max-size 1mb

# 换编码器只需要换 --codec 和对应控件
node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/photo.jpg --out ~/Downloads/已处理 \
  --codec webP --set Quality=80 --set Effort=4

node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/photo.jpg --out ~/Downloads/已处理 \
  --codec mozJPEG --set Quality=80

# 目录输入；默认只扫描一层，可用 --recursive 深入
node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/待处理 --out ~/Downloads/已处理 --codec oxiPNG --set Effort=2
```

`--codec` 接受内部值或页面显示名（大小写、空格、标点不敏感），例如 `webP` / `WebP`、`mozJPEG` / `MozJPEG`、`jxl` / `JPEG XL (beta)`。

### 查看可用控件

不确定某编码器有哪些控件、取值范围是什么时，先跑：

```bash
node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/photo.jpg --codec webP --list-controls
```

输出 JSON，包含 `name`、`type`、当前值、范围或选项。可重复 `--set` 先打开子面板再列出其新控件：

```bash
node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/photo.jpg --codec avif --list-controls --set Resize=true
```

### 设置任意表单控件

```bash
# Lossless 是复选框，值用 true / false
node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/photo.jpg --out ~/Downloads/out \
  --codec webP --set Lossless=true

# 带空格的控件名加引号；下拉框可用选项文本或 option value
node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/photo.jpg --out ~/Downloads/out \
  --codec avif --set "Subsample chroma=4:2:0" --set "Tuning=SSIM"

# 先开 Resize，再调 Width；这组参数会把 3840x2160 改成 1920x1080
node .agents/skills/squoosh-editor/scripts/squoosh-editor.mjs \
  ~/Downloads/photo.jpg --out ~/Downloads/out \
  --codec avif --set Quality=40 --set Resize=true --set Width=1920
```

- `--set` 可重复，按传入顺序依次应用；打开子面板的开关要放在使用其控件之前
- 数值控件会检查当前输入框的 `min` / `max`，不合法的值会直接报错
- 复选框兼容 `true/false`、`1/0`、`on/off`
- 下拉框匹配时忽略大小写和标点；找不到选项会列出所有可选项
- 控件名按界面标签匹配，也接受复选框的 `name` 属性（如 `resize.enable` / `quantize.enable`）
- `--settings <JSON文件>` 可从 JSON 对象读取一组控件值，例如 `{"Quality": 40, "Effort": 4}`；其条目按参数出现顺序应用，随后应用后续 `--set`

### 按最大体积自适应调 Quality

`--max-size` 是可选参数，仅在显式传入时启用；不会改变默认行为。大小可写字节数或带 `b/kb/kib/mb/mib/gb/gib` 单位，`1mb` = 1,000,000 bytes。

启用后脚本按这个顺序自适应，用户不用手动挑不同文件的 Quality：

1. 先完整应用 `--set` 给出的基线参数（如 Quality 40、Effort 4）并编码。
2. 若基线输出 **< 100000 bytes** 且 Quality < 60，则把 Quality 提到 **60** 再编码。没有 `--min-size` 参数，这个 100KB → Quality 60 规则是固定的；如果编码器不支持 Quality 60 则跳过。
3. 若输出 **> max-size**，则每次把 Quality 降低 5（Quality 范围 ≤1 的编码器如 Browser JPEG 每次降 0.05）并重新编码，直到不超过上限；如果轮到 Quality 最小值仍超限，脚本报错。
4. 自适应只改界面里的 `Quality` 数值控件，不会自动改 Resize；没有 Quality 控件的编码器会拒绝 `--max-size`。

每一步的当前体积与 Quality 都会打到终端。对大图，`--max-size` 意味着会进行多次编解码，耗时相应增加；`--timeout` 对每一次编码单独生效。

## 选项

| 选项                    | 说明                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `--codec <编码器>`      | 必填。`avif`、`browserJPEG`、`browserPNG`、`jxl`、`mozJPEG`、`oxiPNG`、`qoi`、`webP`、`wp2`      |
| `--set <控件>=<值>`     | 可重复。设置右侧输出面板中任意 label 表单控件                                                    |
| `--settings <JSON文件>` | 可选的控件 JSON 对象                                                                             |
| `--max-size <大小>`     | 可选的体积上限；超限自动降低 Quality，<100000 bytes 时提到 Quality 60；支持 mb/mib/kb/kib 等单位 |
| `--list-controls`       | 载入示例图、选好编码器并展开高级设置，输出控件清单，不写文件                                     |
| `--out <目录>` / `-o`   | 普通处理必填，输出目录                                                                           |
| `--limit <数量>`        | 只处理前 N 张待处理图片，便于试跑                                                                |
| `--overwrite`           | 已有输出文件也重新编码                                                                           |
| `--recursive`           | 递归扫描输入目录                                                                                 |
| `--timeout <秒>`        | 单次编码等待超时，默认 240（不是编辑器参数）                                                     |
| `--chrome <路径>`       | 指定 Chrome；否则尝试 `CHROME_PATH` 和常见安装位置                                               |

## 编码器与常见控件

| `--codec`     | 页面显示           | 输出扩展名 | 常见控件                                                                                  |
| ------------- | ------------------ | ---------- | ----------------------------------------------------------------------------------------- |
| `avif`        | AVIF               | `.avif`    | Quality 0–99，Effort 0–10，Lossless，Subsample chroma，Tuning 等                          |
| `webP`        | WebP               | `.webp`    | Quality 0–100，Effort 0–6，Lossless，Alpha quality，Filter strength 等                    |
| `mozJPEG`     | MozJPEG            | `.jpg`     | Quality 0–100，Channels，Progressive rendering，Smoothing，Trellis quantization passes 等 |
| `browserJPEG` | Browser JPEG       | `.jpg`     | Quality **0–1**（注意不是 0–100）                                                         |
| `browserPNG`  | Browser PNG        | `.png`     | 基本只有 Resize、Reduce palette                                                           |
| `jxl`         | JPEG XL (beta)     | `.jxl`     | Quality 0–99.9，Effort 1–9，Lossless，Auto edge filter 等                                 |
| `oxiPNG`      | OxiPNG             | `.png`     | Interlace，Effort 0–6                                                                     |
| `qoi`         | QOI                | `.qoi`     | 基本只有 Resize、Reduce palette                                                           |
| `wp2`         | WebP v2 (unstable) | `.wp2`     | Quality 0–95，Effort 0–9，Passes，Spatial noise shaping 等                                |

上表只是速查，控件名称与范围以 `--list-controls` 的实时结果为准。`Resize` 打开后会出现 `Method`、`Preset`、`Width`、`Height` 等控件；`Reduce palette` 打开后会出现 `Colors`、`Dithering`。这些同样直接走 `--set`，脚本并未为某个编码器写死流程。

## 输入与输出规则

- 输入可以是图片文件或目录；目录只扫描 jpg/jpeg/png/webp/avif/gif/bmp（`--recursive` 才递归）
- 输出始终是平铺目录：`原主名 + 编码器对应的扩展名`
- 输出目录在递归输入目录内会被自动排除，避免把产物再次当作输入
- 默认跳过任何已存在的同名输出文件（不验证内容），用于断点续跑；**换参数或覆盖损坏文件请加 `--overwrite`**
- 不同输入的输出文件名冲突会直接报错
- 不改动源文件：先写输出目录内的临时文件，再重命名
- 脚本不按时间筛选输入。需要按 Finder「添加日期」选文件时，先自己列清单，例如 `mdls -raw -name kMDItemDateAdded ~/Downloads/photo.jpg`；不要和 mtime 混淆

## 依赖与环境

- **Node.js 22+**：使用内置 `WebSocket` 与 `fetch`，不需要安装 Puppeteer 或其它 npm 包
- 已用 Chrome 159 验证；Chrome 路径不标准时传 `--chrome` 或设 `CHROME_PATH`
- 首次运行需能访问 `https://squoosh.app`，页面会加载 WASM 编码器
- 输出目录必须可写；在 DSH 的 sandbox 中写工作区外路径时，要给该次执行的写权限
- 串行编码；2K–4K 图片通常几秒到十几秒一张，不同编码器耗时相差很大

## 脚本如何操作编辑器

以下选择器已经实测；Squoosh 前端改版导致失败时，用这些信息修脚本。

1. 打开 `https://squoosh.app/editor` 会 301 到首页 `/`；上传文件后前端用 `history.pushState` 把地址变为 `/editor`。等待首页文件输入框出现，不要依赖初始 URL 一直保持 `/editor`。
2. 首页有一个隐藏的 `input[type=file]`。用 CDP `Runtime.evaluate` 取 `objectId`，再 `DOM.setFileInputFiles` 即可触发 Preact 的文件变更，无需系统文件对话框。
3. 上传后有两个可见 `<select>`：左边是原图（`identity`），右边是输出编码器（默认 `mozJPEG`）。取 `getBoundingClientRect().x` 最大的那个，按 `--codec` 设置其 value，并冒泡派发 `input` / `change`。
4. 切换编码器前先等右侧默认 MozJPEG 的初次编码完成并记录其 Blob URL。切到目标编码器后要等 `a[download]` 的 `href` 变成**新的 blob URL**，不能仅靠扩展名判断——`browserJPEG`/`mozJPEG` 都输出 `.jpg`，`browserPNG`/`oxiPNG` 都输出 `.png`。
5. 选择输出右半区的控件要限定 `getBoundingClientRect().x > innerWidth / 2`（页面为 1440×1000）。控件名由 `<label>` 文本第一个冒号前的内容取得（匹配时忽略大小写、空白与标点）。
6. 高级选项折叠在文本以 `Advanced settings` 开头的 `<label>` 中，点击其内部 checkbox 展开。脚本每次都会尝试展开，因此 `Sharpness`、`Tuning`、`Subsample chroma`、`Filter strength` 等都能直接 `--set`。
7. 输入框是 Preact 受控组件：对 range/number 用 `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set` 赋值，再派发 `input` 与 `change`（bubbles）。checkbox 用 `.click()`；select 直接设 value 后派发 `input` 和 `change`。
8. 每次真正改变一个控件后，等待右侧 `a[download]` 的 blob URL 变化；没有固定 sleep 判定。连续设置多个控件时，每个变化都单独等一次，避免旧编码结果晚到。
9. 完成判定不依赖 `console.timeEnd`：编码日志可能来自 worker，页面 target 的 CDP 事件未必收得到。等 DOM 的 blob URL 变化与控件当前值更稳。
10. 保存时不点下载按钮：在页面内 `fetch(link.href)` 取 `ArrayBuffer`，Base64 传回 Node，写入 `.avif` / `.webp` 等目标文件。
11. 每张都 `Page.navigate` 回 `https://squoosh.app/editor` 重置编辑器，复用同一标签页。
12. Chrome 启动参数包含 `--headless=new --no-sandbox --disable-gpu --remote-debugging-port=0 --user-data-dir=<临时目录> --window-size=1440,1000`。`--no-sandbox` 是在受限 DSH sandbox 中验证可启动的组合；profile 用临时目录，退出时清理。

### 超出表单字段的操作

脚本导出了 `BrowserSession`、`resolveChrome`、`prepareEditor`、`openAdvancedSettings`、`applySetting`、`waitForNewOutput`、`getOutputLinkState` 等函数，`BrowserSession.evaluate` 可以执行任意页面脚本。需要点击 `Rotate` 等按钮，或执行多步自定义流程时，可以在 `.mjs` 中导入这些导出复用启动、载入、等待与关闭逻辑，再按页面标题 / 文本定位并点击 `<button>`。点击后仍按上文方法等待新的 blob URL。源码中的 `processJob` 是保存输出的完整例子。

## 建议的事后校验

脚本只做基础检查（非空、链接未过期），不验证内容能否完整解码。建议对产物再做真实解码和尺寸检查：

```bash
OUT="$HOME/Downloads/已处理"
find "$OUT" -maxdepth 1 -type f -name '*.avif' | wc -l
magick identify -ping -format '%f %m %wx%h\n' "$OUT"/*.avif
for f in "$OUT"/*.avif; do
  ffmpeg -v error -i "$f" -f null - || exit 1
done
```

2026-12-20 实测：44 张 3840×2160 JPG，AVIF、Effort 4、基线 Quality 40，`--max-size 1mb` 自适应后：34 张保留 Quality 40；原超 1 MB 的 2 张中 IMG_9462 降到 Quality 35（960,354 bytes）、IMG_9242 继续降到 Quality 30（923,971 bytes）；原先 <100KB 的 8 张提到 Quality 60。最终 44 张全部 <1 MB，总大小 384.6 MiB → 19.13 MiB（约减少 95.0%），最大 960,354 bytes，均可完整解码。

通用化后另验证了 WebP Quality 40、AVIF Resize 到 1920×1080，以及 `--max-size 1mb` 对上述大/小文件的自动调整结果与手工逐档处理一致。

## 常见错误

| 现象                              | 处理                                                                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| `不支持的 --codec`                | 用 `avif`、`webP`、`mozJPEG` 等内部值，或用页面显示名                                               |
| `缺少 --codec` / `缺少 --out`     | 必填项没有给全；只有 `--list-controls` 可以省略 `--out`                                             |
| `控件「...」出现` 超时            | 控件名拼错，或这是需要先 `--set Resize=true` 等开关才出现的控件；先 `--list-controls` 查准确名称    |
| 值超出范围                        | 不同编码器范围不同（Browser JPEG Quality 是 0–1）；从 `--list-controls` 读取 min/max                |
| `--max-size` 仍超限或没有 Quality | 确认编码器有 Quality 控件；脚本只通过 Quality 调体积；看终端最后一次体积与 Quality 下界             |
| 输出目录 Operation not permitted  | 给本次运行的输出目录写权限；同时确认输入可读                                                        |
| 等待编码超时                      | 确认站点/网络，或加大 `--timeout`；重跑会跳过已存在的输出                                           |
| 已有输出被跳过但想换参数          | 加 `--overwrite`，或换输出目录                                                                      |
| 选择器找不到 / 等待控件超时       | Squoosh 改版了，用上文 DOM 知识更新脚本；先用一张图验证                                             |
| 找不到 Chrome                     | 用 `--chrome` 指路；macOS 常见路径是 `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` |

## 完成检查

- [ ] 编码器与参数来自用户要求，没有套用本 skill 的示例值作为默认值
- [ ] 输入清单和输出目录确认；没有改坏或覆盖原图
- [ ] 输出数量、编码格式、扩展名和必要尺寸校验正确
- [ ] 若使用 `--max-size`，确认每张都 ≤ 上限；基线 <100000 bytes 的已经试过 Quality 60
- [ ] 报告中写明实际使用的 `--codec` / `--set`，以及失败或跳过的数量
