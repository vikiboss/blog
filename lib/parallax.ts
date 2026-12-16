/**
 * 判断图片是否可以做景深视差。
 *
 * img-auto-parallax 需要读取图片像素来估算深度，跨域图片若没有 CORS 响应头会解码失败、
 * 降级成普通图片并打印警告。只允许同源和自己的图床。
 */

const ALLOWED_PARALLAX_HOSTS = new Set(['image.viki.moe'])

export function canUseParallax(src: string): boolean {
  try {
    const url = new URL(src, window.location.href)
    return (
      url.protocol === 'https:' &&
      (url.host === window.location.host || ALLOWED_PARALLAX_HOSTS.has(url.hostname))
    )
  } catch {
    return false
  }
}
