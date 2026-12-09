// Screenshots the direction phones with Playwright's headless Chrome, as app/web-preview/capture.ts does.
//   bun design/directions/shoot.ts                 → <n>-<name>.png (map, light, 390×844 @2x) for every direction
//   bun design/directions/shoot.ts 2 sheet dark /tmp/x.png   → one phone
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

function chromePath(): string {
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), '.cache/ms-playwright')
  const names = existsSync(cache) ? readdirSync(cache).filter((n) => n.startsWith('chromium')).sort().reverse() : []
  for (const name of names) for (const rel of ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell', 'chrome-linux64/chrome', 'chrome-linux/chrome']) {
    const p = join(cache, name, rel)
    if (existsSync(p)) return p
  }
  throw new Error(`No Playwright Chrome under ${cache}`)
}

const dir = import.meta.dir
const files = readdirSync(dir).filter((f) => /^\d-[a-z]+\.html$/.test(f)).sort()
const [only, screen = 'map', theme = 'light', out] = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: chromePath(), args: ['--font-render-hinting=none', '--hide-scrollbars'] })
const jobs = only ? files.filter((f) => f.startsWith(only + '-')).map((f) => ({ f, screen, theme, out: out ?? `/tmp/${f.replace('.html', '')}-${screen}-${theme}.png` }))
  : files.map((f) => ({ f, screen: 'map', theme: 'light', out: join(dir, f.replace('.html', '.png')) }))
for (const j of jobs) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: j.theme === 'dark' ? 'dark' : 'light' })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(`file://${join(dir, j.f)}?solo=${j.screen}&theme=${j.theme}`)
  await page.waitForFunction(() => (globalThis as { __ready?: boolean }).__ready === true, undefined, { timeout: 15000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  await page.locator('.phone').screenshot({ path: j.out })
  console.log(JSON.stringify({ out: j.out, errors }))
  await page.close()
}
await browser.close()
