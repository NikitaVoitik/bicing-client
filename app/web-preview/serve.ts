// The preview server: one page with the app bundle, the app's fonts, and a proxy for the public Bicing feeds.
//   bun app/web-preview/serve.ts [--port 4778]
//   http://localhost:4778/?route=map&theme=dark&fav=1,2&at=41.387,2.170&acct=demo
//   Reservation states: &reserve=ok|aborted|network|timeout|http (what the mocked reserve call answers), &resv=<station id>
//   (a reservation already held), &strikes=1, &noted=1. Settings: &view=bestbet|nearest, &type=ebike|mechanical, &walk=5
import { join } from 'node:path'
import { bundle, fontFaces, FONTS_DIR } from './build'

const ALLOWED = ['https://barcelona.publicbikesystem.net/customer/gbfs/', 'https://api.bsmsa.eu/ext/srvl/bsm/smou/maps/api-pois/bicing/stations/availability', 'https://api.bsmsa.eu/ext/srvl/bsm/maas/app/bicing-api/bicing-dispo/']

function fakeJwt(): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${part({ alg: 'none' })}.${part({ userId: 'preview', iss: 'web-preview' })}.preview`
}

function page(url: URL): string {
  const fav = (url.searchParams.get('fav') ?? '').split(',').filter((id) => id !== '')
  const kv: Record<string, string | number | boolean> = { favourites: JSON.stringify(fav) }
  // Settings and a held reservation, for looking at those states without tapping through.
  const view = url.searchParams.get('view')
  if (view === 'bestbet' || view === 'nearest' || view === 'map') kv['prefs.launchView'] = view
  const type = url.searchParams.get('type')
  if (type === 'any' || type === 'ebike' || type === 'mechanical') kv['prefs.bikeType'] = type
  const walk = Number(url.searchParams.get('walk'))
  if (walk === 5 || walk === 10 || walk === 15) kv['prefs.walkLimit'] = walk
  const strikes = url.searchParams.get('strikes')
  if (strikes !== null) kv['reservation.strikes'] = JSON.stringify({ count: Number(strikes) || 0, at: Date.now() - 3600000 })
  if (url.searchParams.get('noted') === '1') kv['reservation.noteSeen'] = true
  const held = url.searchParams.get('resv')
  if (held !== null && held !== '') {
    const madeAt = Date.now() - 64000
    kv['reservation.active'] = JSON.stringify({ id: 'preview', stationId: held, category: url.searchParams.get('cat') === 'mech' ? 'MECHANICAL_BIKE' : 'ELECTRICAL_BIKE', madeAt: madeAt, ttlSeconds: 319, expiresAt: madeAt + 319000, strikes: 0, userId: '' })
    kv['reservation.noteSeen'] = true
  }
  const stores: Record<string, Record<string, string | number | boolean>> = { 'bicing.kv': kv }
  const vault: Record<string, string> = {}
  if (url.searchParams.get('acct') === 'demo') vault['smou.session'] = JSON.stringify({ accessToken: fakeJwt(), refreshToken: 'preview', userId: 'preview', email: 'owner@example.com', expiresAt: Date.now() + 86400000 })
  const seed = { persona: 'bicing', stores: stores, vault: vault, net: 'offline' }
  const json = JSON.stringify(seed).replace(/</g, '\\u003c')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<title>Bicing web preview</title>
<style>
${fontFaces()}
</style>
</head>
<body>
<div id="phone"></div>
<script>window.__FERRO_SEED__ = ${json}</script>
<script type="module" src="/__app.js"></script>
</body>
</html>`
}

export function startServer(port = 0): { url: string; stop(): void } {
  const server = Bun.serve({
    port: port,
    hostname: '127.0.0.1',
    idleTimeout: 120,
    async fetch(request) {
      const url = new URL(request.url)
      try {
        if (url.pathname === '/') return new Response(page(url), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
        if (url.pathname === '/__app.js') return new Response(await bundle(), { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } })
        if (url.pathname.startsWith('/__fonts/')) {
          const name = decodeURIComponent(url.pathname.slice('/__fonts/'.length))
          if (/^[\w.-]+\.(ttf|otf)$/.test(name) === false) return new Response('bad font name', { status: 400 })
          return new Response(Bun.file(join(FONTS_DIR, name)), { headers: { 'content-type': 'font/ttf' } })
        }
        if (url.pathname === '/__proxy') {
          const target = url.searchParams.get('u') ?? ''
          if (ALLOWED.some((prefix) => target.startsWith(prefix)) === false) return new Response('not allowed', { status: 403 })
          const answer = await fetch(target, { headers: { accept: 'application/json' } })
          return new Response(await answer.arrayBuffer(), { status: answer.status, headers: { 'content-type': answer.headers.get('content-type') ?? 'application/json' } })
        }
        if (url.pathname === '/favicon.ico') return new Response(null, { status: 204 })
        return new Response('not found', { status: 404 })
      } catch (error) {
        console.error(error)
        return new Response(String(error instanceof Error ? (error.stack ?? error.message) : error), { status: 500, headers: { 'content-type': 'text/plain' } })
      }
    },
  })
  return { url: `http://127.0.0.1:${server.port}`, stop: () => server.stop(true) }
}

if (import.meta.main) {
  const at = process.argv.indexOf('--port')
  const server = startServer(at >= 0 ? Number(process.argv[at + 1]) : 4778)
  await bundle()
  console.log(`Bicing web preview: ${server.url}/?route=map`)
}
