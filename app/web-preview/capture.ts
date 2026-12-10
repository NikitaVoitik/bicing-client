// Screenshots a route of the web preview with headless Chrome (Playwright's cached headless shell).
//   bun app/web-preview/capture.ts --route station --params '{"id":"1"}' --theme dark --query fav=1,2 --out /tmp/s.png
//   --tap "Label" (repeatable) taps a text first; --drag "Label,dy" drags a text by dy points (the sheet);
//   --scrollto "Label" scrolls it into view before the shot.
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startServer } from './serve'

function chromePath(): string {
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), '.cache/ms-playwright')
  const names = existsSync(cache) ? readdirSync(cache).filter((name) => name.startsWith('chromium')).sort().reverse() : []
  for (const name of names) {
    for (const relative of ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell', 'chrome-linux64/chrome', 'chrome-linux/chrome']) {
      const path = join(cache, name, relative)
      if (existsSync(path)) return path
    }
  }
  throw new Error(`No Playwright Chrome found under ${cache}`)
}

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`)
  return at >= 0 ? process.argv[at + 1] : undefined
}

const route = arg('route') ?? 'map'
const theme = arg('theme') ?? 'light'
const out = arg('out') ?? '/tmp/bicing-preview.png'
const query = new URLSearchParams({ route: route, theme: theme, anim: '0' })
const params = arg('params')
if (params !== undefined) query.set('params', params)
for (const pair of (arg('query') ?? '').split('&').filter((item) => item !== '')) {
  const [key, value] = pair.split('=')
  if (key !== undefined) query.set(key, value ?? '')
}

const server = startServer(0)
const browser = await chromium.launch({ executablePath: chromePath(), args: ['--font-render-hinting=none', '--hide-scrollbars'] })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: theme === 'dark' ? 'dark' : 'light' })
const errors: string[] = []
page.on('pageerror', (error) => errors.push(String(error)))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text())
})
await page.goto(`${server.url}/?${query.toString()}`)
await page.waitForFunction(() => (globalThis as { __ferroReady?: boolean }).__ferroReady === true, undefined, { timeout: 30000 })
await page.waitForTimeout(Number(arg('wait') ?? '2500'))
for (const tap of process.argv.flatMap((value, index) => (process.argv[index - 1] === '--tap' ? [value] : []))) {
  await page.getByText(tap, { exact: true }).first().click()
  await page.waitForTimeout(800)
}
// --drag "Label,dy": presses on a text and drags it dy points (negative is up), slowly, then lets go: for the sheet's
// detents ("Best bet,-400" pulls the sheet to full height).
const drag = arg('drag')
if (drag !== undefined) {
  const cut = drag.lastIndexOf(',')
  const box = await page.getByText(drag.slice(0, cut), { exact: true }).first().boundingBox()
  if (box !== null) {
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const dy = Number(drag.slice(cut + 1))
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + dy, { steps: 20 })
    await page.waitForTimeout(150)
    await page.mouse.move(x, y + dy + Math.sign(dy), { steps: 2 })
    await page.mouse.up()
    await page.waitForTimeout(900)
  }
}
// --scrollto "Bike type": scrolls the screen so that text is in view (for settings further down a tab).
const scrollTo = arg('scrollto')
if (scrollTo !== undefined) {
  await page.getByText(scrollTo, { exact: true }).first().evaluate((node) => node.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(300)
}
await page.locator('#phone').screenshot({ path: out })
await browser.close()
server.stop()
console.log(JSON.stringify({ out: out, errors: errors }))
