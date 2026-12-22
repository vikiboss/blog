'use client'

import Zoom from 'react-medium-image-zoom'
import { useEffect, useId, useRef, useState } from 'react'

import {
  canUseParallax,
  isTouchParallaxDevice,
  loadParallaxRuntime,
  syncParallaxTrigger,
  useParallaxEnabled,
} from '@/lib/utils/parallax'

import 'react-medium-image-zoom/dist/styles.css'

const TAG = 'img-auto-parallax'

interface ParallaxCoverProps {
  src: string
  alt: string
  className?: string
  sizes?: string
  priority?: boolean
}

/**
 * 文章封面图：保留 medium-image-zoom 的点击放大，同时叠加景深视差效果。
 *
 * 视差层 pointer-events: none，默认跟随鼠标悬停移动，点击穿透到下方真实 <img>。
 */
export function ParallaxCover({ src, alt, className, sizes, priority }: ParallaxCoverProps) {
  const [zoomMargin, setZoomMargin] = useState(20)
  const parallaxEnabled = useParallaxEnabled()
  const coverId = useId()
  const hostRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const update = () => setZoomMargin(window.innerWidth > 768 ? 36 : 8)
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  useEffect(() => {
    let disposed = false
    let stopTriggerWatch: (() => void) | undefined
    let gyroApi:
      | Pick<typeof import('img-auto-parallax'), 'getGyroPermission' | 'requestGyroPermission'>
      | undefined
    const host = hostRef.current
    if (!host) return

    const image = host.querySelector('img')
    if (!image) return

    if (!parallaxEnabled || !canUseParallax(image.currentSrc || image.src)) {
      host.querySelector(TAG)?.remove()
      return
    }

    loadParallaxRuntime().then((runtime) => {
      if (disposed || !image.isConnected) return
      gyroApi = runtime

      const element = document.createElement(TAG)
      element.setAttribute('src', src)
      element.setAttribute('alt', alt)
      element.setAttribute('smoothing', '300')
      element.setAttribute('strength', '0.03')
      // 视差层 pointer-events: none，无法自己接收悬停事件，改由外层容器作为鼠标目标。
      element.setAttribute('trigger-hover-target', `[data-parallax-cover="${coverId}"]`)
      stopTriggerWatch = syncParallaxTrigger(element)
      element.className = 'parallax-cover-layer'

      if (sizes) element.setAttribute('sizes', sizes)
      if (priority) element.setAttribute('fetchpriority', 'high')

      image.parentNode?.insertBefore(element, image.nextSibling)
    })

    const onHostClick = () => {
      if (isTouchParallaxDevice() && gyroApi?.getGyroPermission() === 'prompt') {
        void gyroApi.requestGyroPermission()
      }
    }
    host.addEventListener('click', onHostClick)

    return () => {
      disposed = true
      stopTriggerWatch?.()
      host.removeEventListener('click', onHostClick)
      host.querySelector(TAG)?.remove()
    }
  }, [src, alt, sizes, priority, coverId, parallaxEnabled])

  return (
    <Zoom zoomMargin={zoomMargin} wrapElement="span">
      <span ref={hostRef} data-parallax-cover={coverId} className="parallax-cover-host">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          sizes={sizes}
          className={className}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
        />
      </span>
    </Zoom>
  )
}
