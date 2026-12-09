// The preview's network rule, installed before any app module loads.
//   The public Bicing feeds (GBFS, the SMOU map feed, predictions) go through the preview server's /__proxy, so the
//   map shows live data. Account calls never leave the page: with `acct=demo` they get the preview stand-ins below
//   (for looking at the signed-in screens); otherwise they fail like a phone with no signal.
import { urlParams } from './env'

const real = globalThis.fetch.bind(globalThis)
const PUBLIC = [
  'https://barcelona.publicbikesystem.net/customer/gbfs/',
  'https://api.bsmsa.eu/ext/srvl/bsm/smou/maps/api-pois/bicing/stations/availability',
  'https://api.bsmsa.eu/ext/srvl/bsm/maas/app/bicing-api/bicing-dispo/',
]

const DEMO: [RegExp, unknown][] = [
  [/\/bicing-api\/bicing\/info\//, { planName: 'Tarifa Plana', status: 'ACTIVE', startTime: '2026-03-01T00:00:00Z', endTime: '2027-02-28T23:59:59Z', autoRenew: true, virtualKey: true, vinculationStatus: 'LINKED' }],
  [/\/customer\/v3\/profile\/keys/, [{ msnbc: 'preview-key', msnemb: '', type: 'VIRTUAL', activationStatus: 'ACTIVE' }]],
  [/\/customer\/v3\/profile\/subscriptions/, [{ id: 1, planId: 1, planName: 'Tarifa Plana', type: 'ANNUAL', startTime: '2026-03-01T00:00:00Z', endTime: '2027-02-28T23:59:59Z', maxBikes: 1, status: 'ACTIVE', autoRenew: true }]],
  [/\/customer\/v3\/profile\/trips\?open=True/, urlParams.get('ride') === '1' ? { tripCount: 1, trips: [{ id: 'preview', startTime: new Date(Date.now() - 7 * 60000).toISOString(), startStation: { name: 'Pl. Catalunya' } }] } : { tripCount: 0, trips: [] }],
  [/\/customer\/v3\/profile\/trips/, { tripCount: 0, trips: [] }],
]

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (PUBLIC.some((prefix) => url.startsWith(prefix))) return real(`/__proxy?u=${encodeURIComponent(url)}`, init)
  if (urlParams.get('acct') === 'demo') {
    for (const [pattern, body] of DEMO) if (pattern.test(url)) return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  throw new TypeError('Network request failed (web preview is offline for this host)')
}) as typeof fetch
