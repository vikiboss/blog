/**
 * 判断图片是否可以做景深视差。
 *
 * img-auto-parallax 需要读取图片像素来估算深度，跨域图片若没有 CORS 响应头会解码失败、
 * 降级成普通图片并打印警告。只允许同源和自己的图床。
 */

const ALLOWED_PARALLAX_HOSTS = new Set(['image.viki.moe'])

const TOUCH_PARALLAX_QUERY = '(hover: none) and (pointer: coarse)'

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

export function isTouchParallaxDevice(): boolean {
  return window.matchMedia(TOUCH_PARALLAX_QUERY).matches
}

/**
 * 为视差元素设置触发方式：
 * - 桌面端跟随鼠标悬停；
 * - 触屏设备使用动作感应，不回退到滚动触发。
 *
 * 返回清理函数，用于移除媒体查询监听。
 */
export function syncParallaxTrigger(element: HTMLElement): () => void {
  const query = window.matchMedia(TOUCH_PARALLAX_QUERY)
  const update = () => element.setAttribute('trigger', query.matches ? 'gyro' : 'hover')

  update()
  query.addEventListener('change', update)
  return () => query.removeEventListener('change', update)
}
