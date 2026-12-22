'use client'

import { useSyncExternalStore } from 'react'

/**
 * 判断图片是否可以做景深视差。
 *
 * img-auto-parallax 需要读取图片像素来估算深度，跨域图片若没有 CORS 响应头会解码失败、
 * 降级成普通图片并打印警告。只允许同源和自己的图床。
 *
 * 移动端（窄屏或触屏设备）一律不启用视差，避免深度估计带来的耗电与交互问题。
 */

const ALLOWED_PARALLAX_HOSTS = new Set(['image.viki.moe'])

const TOUCH_PARALLAX_QUERY = '(hover: none) and (pointer: coarse)'

// 窄屏或触屏设备视为移动端，不启用任何视差效果
const MOBILE_PARALLAX_QUERY = `(max-width: 768px), ${TOUCH_PARALLAX_QUERY}`

// onnxruntime-web 的 WebGPU wasm 超过 Cloudflare Workers 单文件 25 MiB 限制，改从 CDN 加载
const PARALLAX_ORT_WASM_PATH = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'

let parallaxRuntimePromise: Promise<typeof import('img-auto-parallax')> | undefined

export function loadParallaxRuntime() {
  parallaxRuntimePromise ??= import('img-auto-parallax').then(async (runtime) => {
    runtime.configure({ wasmPaths: PARALLAX_ORT_WASM_PATH })
    await import('img-auto-parallax/define')
    return runtime
  })
  return parallaxRuntimePromise
}

export function isParallaxEnabled(): boolean {
  return !window.matchMedia(MOBILE_PARALLAX_QUERY).matches
}

export function canUseParallax(src: string): boolean {
  if (!isParallaxEnabled()) return false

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
 * 监听视口变化，供组件在桌面/移动端切换时创建或销毁视差元素。
 * SSR 快照为 false，保证服务端渲染与首次 hydration 一致。
 */
function subscribeToViewport(callback: () => void): () => void {
  const query = window.matchMedia(MOBILE_PARALLAX_QUERY)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

function getServerParallaxEnabled(): boolean {
  return false
}

export function useParallaxEnabled(): boolean {
  return useSyncExternalStore(subscribeToViewport, isParallaxEnabled, getServerParallaxEnabled)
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
