'use client'

import Zoom from 'react-medium-image-zoom'
import { useEffect, useRef, useState } from 'react'

import { canUseParallax } from '@/lib/parallax'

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
 * 视差层 pointer-events: none，由 sway/scroll 驱动，点击穿透到下方真实 <img>。
 */
export function ParallaxCover({ src, alt, className, sizes, priority }: ParallaxCoverProps) {
  const [zoomMargin, setZoomMargin] = useState(20)
  const hostRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const update = () => setZoomMargin(window.innerWidth > 768 ? 36 : 8)
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  useEffect(() => {
    let disposed = false
    const host = hostRef.current
    if (!host) return

    const image = host.querySelector('img')
    if (!image) return

    if (!canUseParallax(image.currentSrc || image.src)) return

    import('img-auto-parallax/define').then(() => {
      if (disposed || !image.isConnected) return

      const element = document.createElement(TAG)
      element.setAttribute('src', src)
      element.setAttribute('alt', alt)
      element.setAttribute('smoothing', '300')
      element.setAttribute('strength', '0.03')
      element.setAttribute('idle', 'sway')
      element.setAttribute('trigger', 'scroll')
      element.className = 'parallax-cover-layer'

      if (sizes) element.setAttribute('sizes', sizes)
      if (priority) element.setAttribute('fetchpriority', 'high')

      image.after(element)
    })

    return () => {
      disposed = true
      host.querySelector(TAG)?.remove()
    }
  }, [src, alt, sizes, priority])

  return (
    <Zoom zoomMargin={zoomMargin} wrapElement="span">
      <span ref={hostRef} className="parallax-cover-host">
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
