// Bundles the real app (app/src/index.tsx and everything it imports) for the browser, with the NitroUI packages,
// BicingKit and MMKV swapped for the DOM implementations in ./shim. Adapted from Ferro's web preview.
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import type { BunPlugin } from 'bun'

export const HERE = import.meta.dir
export const APP = resolve(HERE, '..')
export const FONTS_DIR = join(APP, 'src/assets/fonts')

const SHIMS: Record<string, string> = {
  'nitro-ui-renderer': join(HERE, 'shim/renderer.tsx'),
  'nitro-ui-renderer/hybrids': join(HERE, 'shim/hybrids.ts'),
  'nitro-ui-navigation': join(HERE, 'shim/navigation.tsx'),
  'nitro-ui-core': join(HERE, 'shim/core.ts'),
  'nitro-mmkv': join(HERE, 'shim/mmkv.ts'),
  'app-bicingkit': join(HERE, 'shim/bicingkit.tsx'),
}

const NAVIGATION = realpathSync(join(APP, 'node_modules/nitro-ui-navigation'))
const FROM: [RegExp, string][] = [
  [/^react($|\/)/, APP],
  [/^react-dom($|\/)/, HERE],
  [/^scheduler($|\/)/, HERE],
  [/^@react-navigation\//, NAVIGATION],
]

const previewPlugin: BunPlugin = {
  name: 'bicing-web-preview',
  setup(build) {
    build.onResolve({ filter: /^(nitro-ui-renderer|nitro-ui-renderer\/hybrids|nitro-ui-navigation|nitro-ui-core|nitro-mmkv|app-bicingkit)$/ }, (args) => ({ path: SHIMS[args.path] as string }))
    build.onResolve({ filter: /^(react|react-dom|scheduler|@react-navigation\/[a-z-]+)($|\/)/ }, (args) => {
      for (const [pattern, from] of FROM) if (pattern.test(args.path)) return { path: Bun.resolveSync(args.path, from) }
      return undefined
    })
    build.onLoad({ filter: /\.(ttf|otf)$/ }, (args) => ({ contents: `export default ${JSON.stringify(fontName(args.path))}`, loader: 'js' }))
    build.onLoad({ filter: /\.svg$/ }, (args) => ({
      contents: `import { svgAsset } from ${JSON.stringify(SHIMS['nitro-ui-renderer/hybrids'])}\nexport default svgAsset(${JSON.stringify(readFileSync(args.path, 'utf8'))})`,
      loader: 'js',
    }))
  },
}

export function fontName(path: string): string {
  return basename(path).replace(/\.(ttf|otf)$/, '')
}

export function fontFaces(): string {
  return readdirSync(FONTS_DIR)
    .filter((file) => /\.(ttf|otf)$/.test(file))
    .map((file) => `@font-face { font-family: "${fontName(file)}"; src: url("/__fonts/${file}"); font-display: block; }`)
    .join('\n')
}

function newestMtime(dir: string): number {
  let newest = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const path = join(dir, entry.name)
    newest = Math.max(newest, entry.isDirectory() ? newestMtime(path) : statSync(path).mtimeMs)
  }
  return newest
}

let cached: { js: string; stamp: number } | undefined

export async function bundle(): Promise<string> {
  const stamp = Math.max(newestMtime(join(APP, 'src')), newestMtime(join(HERE, 'shim')), statSync(join(HERE, 'entry.tsx')).mtimeMs)
  if (cached !== undefined && cached.stamp === stamp) return cached.js
  const result = await Bun.build({
    entrypoints: [join(HERE, 'entry.tsx')],
    target: 'browser',
    format: 'esm',
    plugins: [previewPlugin],
    define: { __DEV__: 'true', 'process.env.NODE_ENV': '"development"' },
    tsconfig: join(APP, 'tsconfig.json'),
    throw: false,
  })
  if (result.success === false) throw new Error(`web-preview bundle failed:\n${result.logs.map((log) => String(log)).join('\n')}`)
  const output = result.outputs.find((file) => file.kind === 'entry-point')
  if (output === undefined) throw new Error('web-preview bundle produced no entry point')
  const js = await output.text()
  cached = { js: js, stamp: stamp }
  return js
}
