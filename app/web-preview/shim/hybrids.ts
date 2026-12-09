// `nitro-ui-renderer/hybrids`: the app only constructs ImageLoader. An SVG import becomes one through `svgAsset`.

type ImageSource = ArrayBuffer | { resourceName: string } | { url: string } | unknown

function sniff(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg'
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png'
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return 'image/gif'
  if (bytes[0] === 0x52 && bytes[1] === 0x49) return 'image/webp'
  if (bytes[0] === 0x3c) return 'image/svg+xml'
  return 'application/octet-stream'
}

/** Resolves its source to a URL the DOM `Image` can draw. */
export class ImageLoader {
  url: string | undefined
  readonly ready: Promise<string | undefined>
  constructor(load: () => Promise<ImageSource>, _options?: unknown, url?: string) {
    this.url = url
    this.ready =
      url !== undefined
        ? Promise.resolve(url)
        : load().then(
            (source) => {
              if (source instanceof ArrayBuffer) this.url = URL.createObjectURL(new Blob([source], { type: sniff(new Uint8Array(source, 0, Math.min(4, source.byteLength))) }))
              else if (typeof source === 'object' && source !== null && typeof (source as { url?: unknown }).url === 'string') this.url = (source as { url: string }).url
              return this.url
            },
            () => undefined,
          )
  }
  loadImage(): Promise<never> {
    return Promise.reject(new Error('ImageLoader.loadImage is not available in the web preview.'))
  }
  requestImage(): void {}
  dropImage(): void {}
}

/** What `import icon from './x.svg'` evaluates to in the preview bundle. */
export function svgAsset(svg: string): ImageLoader {
  const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
  return new ImageLoader(async () => ({ url: url }), undefined, url)
}

/** A bitmap import (`.png`, `.jpg`, `.webp`), served by the preview server. */
export function urlAsset(url: string): ImageLoader {
  return new ImageLoader(async () => ({ url: url }), undefined, url)
}
