import type { Plugin } from 'vite'

// ONNX Runtime 的 WebGPU wasm 超过 Cloudflare Workers 单文件 25 MiB 上限，构建时改为引用 CDN
const ORT_WASM_RE = /ort-wasm-simd-threaded\.asyncify\..*\.wasm$/
const ORT_WASM_CDN =
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.asyncify.wasm'

export function externalWasmPlugin(): Plugin {
  return {
    name: 'external-ort-wasm',
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== 'asset' || !ORT_WASM_RE.test(fileName)) continue

        delete bundle[fileName]

        const localUrl = `/${fileName}`
        for (const other of Object.values(bundle)) {
          if (other.type === 'chunk' && other.code.includes(localUrl)) {
            other.code = other.code.replaceAll(localUrl, ORT_WASM_CDN)
          }
        }
      }
    },
  }
}
