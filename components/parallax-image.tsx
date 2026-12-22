'use client'

import mediumZoom from 'medium-zoom'
import { useEffect } from 'react'

import { canUseParallax, syncParallaxTrigger, useParallaxEnabled } from '@/lib/parallax'

const TAG = 'img-auto-parallax'

/**
 * 将正文图片升级为景深视差图片。
 *
 * 只会替换 figure.image-figure 里带 data-parallax 标记的图片，
 * 不影响 emoji、头像、缩略图以及被链接包裹的图片。
 */
export function ArticleParallaxImages() {
  const parallaxEnabled = useParallaxEnabled()

  useEffect(() => {
    const cleanupFns: Array<() => void> = []
    let disposed = false

    if (!parallaxEnabled) return

    // 组件在模块加载时会调用 customElements.define，必须在浏览器里延后导入。
    import('img-auto-parallax/define').then(() => {
      if (disposed) return

      const root = document.querySelector('main') || document.body
      const images = Array.from(
        root.querySelectorAll<HTMLImageElement>('figure.image-figure img[data-parallax]'),
      ).filter((img) => !img.closest('a') && canUseParallax(img.currentSrc || img.src))

      for (const img of images) {
        const observer = new IntersectionObserver(
          (entries) => {
            if (!entries.some((entry) => entry.isIntersecting)) return
            observer.disconnect()
            const cleanup = upgrade(img)
            if (cleanup) cleanupFns.push(cleanup)
          },
          { rootMargin: '300px' },
        )
        observer.observe(img)
        cleanupFns.push(() => observer.disconnect())
      }
    })

    return () => {
      disposed = true
      cleanupFns.forEach((fn) => fn())
    }
  }, [parallaxEnabled])

  return null
}

function upgrade(img: HTMLImageElement): (() => void) | null {
  const src = img.currentSrc || img.src
  if (!src) return null

  const element = document.createElement(TAG)
  element.setAttribute('src', src)
  element.setAttribute('alt', img.alt || '')
  element.setAttribute('smoothing', '300')
  element.setAttribute('idle', 'none')
  element.setAttribute('strength', '0.03')
  element.setAttribute('focus-blur', '0.4')
  element.setAttribute('focus-blur-on', 'hover')
  element.className = img.className
  element.style.cssText = img.style.cssText

  if (img.getAttribute('width')) element.setAttribute('width', img.getAttribute('width')!)
  if (img.getAttribute('height')) element.setAttribute('height', img.getAttribute('height')!)
  if (img.loading) element.setAttribute('loading', img.loading)
  if (img.referrerPolicy) element.setAttribute('referrerpolicy', img.referrerPolicy)

  img.replaceWith(element)
  const stopTriggerWatch = syncParallaxTrigger(element)

  // 组件使用 shadow DOM，medium-zoom 无法直接选中内部图片。
  // 这里为升级后的图片单独创建 zoom 实例，并在宿主点击时打开。
  let zoom: ReturnType<typeof mediumZoom> | undefined
  let disposed = false
  let shadowObserver: MutationObserver | undefined

  const attachZoom = () => {
    if (disposed || zoom) return
    const shadowImg = element.shadowRoot?.querySelector('img')
    if (!shadowImg) return

    zoom = mediumZoom(shadowImg, {
      margin: window.innerWidth > 768 ? 36 : 8,
      background: 'var(--color-bg-primary, #fff)',
    })
  }

  attachZoom()
  if (!zoom) {
    shadowObserver = new MutationObserver(() => {
      attachZoom()
      if (zoom) shadowObserver?.disconnect()
    })
    shadowObserver.observe(element, { childList: true })
  }

  const onClick = () => zoom?.open()
  element.addEventListener('click', onClick)

  return () => {
    disposed = true
    element.removeEventListener('click', onClick)
    zoom?.detach()
    shadowObserver?.disconnect()
    stopTriggerWatch()
    element.replaceWith(img)
  }
}
