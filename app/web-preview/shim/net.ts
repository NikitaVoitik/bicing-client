// The preview's network rule, installed before any app module loads. Nothing here ever calls the reservation or unlock endpoints.
//   The public Bicing feeds (GBFS, the SMOU map feed, predictions) go through the preview server's /__proxy, so the
//   map shows live data. Account calls never leave the page: with `acct=demo` they get the preview stand-ins below
//   (for looking at the signed-in screens); otherwise they fail like a phone with no signal.
import { urlParams } from './env'

/** An open trip shaped like the captured one (docs/API.md, section 7). */
function openTrip(start: Date, station: string) {
  return { tripId: 1, startTime: start.toISOString(), startStationName: station, endTime: null, duration: 0, price: 0, open: true, bike: { obcn: '1721', propulsionType: 'ELECTRIC_ASSIST', batteryRsoc: 82 } }
}

const real = globalThis.fetch.bind(globalThis)
const PUBLIC = [
  'https://barcelona.publicbikesystem.net/customer/gbfs/',
  'https://api.bsmsa.eu/ext/srvl/bsm/smou/maps/api-pois/bicing/stations/availability',
  'https://api.bsmsa.eu/ext/srvl/bsm/maas/app/bicing-api/bicing-dispo/',
]

/** Set once the mocked unlock answered: with `unlockRide=1` the next open-trips poll then finds a ride. */
let unlocked = false

const DEMO: [RegExp, unknown][] = [
  [/\/bicing-api\/bicing\/info\//, { planName: 'Tarifa Plana', status: 'ACTIVE', startTime: '2026-03-01T00:00:00Z', endTime: '2027-02-28T23:59:59Z', autoRenew: true, virtualKey: true, vinculationStatus: 'LINKED' }],
  [/\/customer\/v3\/profile\/keys/, [{ msnbc: 'preview-key', msnemb: '', type: 'VIRTUAL', activationStatus: 'ACTIVE' }]],
  [/\/customer\/v3\/profile\/subscriptions/, [{ id: 1, planId: 1, planName: 'Tarifa Plana', type: 'ANNUAL', startTime: '2026-03-01T00:00:00Z', endTime: '2027-02-28T23:59:59Z', maxBikes: 1, status: 'ACTIVE', autoRenew: true }]],
  [/\/customer\/v3\/profile\/trips\?open=True/, urlParams.get('ride') === '1' ? { tripCount: 1, trips: [openTrip(new Date(Date.now() - 7 * 60000), 'PL. CATALUNYA, 7')] } : { tripCount: 0, trips: [] }],
  [/\/customer\/v3\/profile\/trips/, { tripCount: 1, trips: [{ tripId: 2, startTime: new Date(Date.now() - 26 * 3600000).toISOString(), endTime: new Date(Date.now() - 26 * 3600000 + 1251000).toISOString(), startStationName: 'PL. CATALUNYA, 7', endStationName: 'C/ MARINA, 199', duration: 1251, open: false, finalPrice: 0.4, bike: { obcn: '1721', propulsionType: 'ELECTRIC_ASSIST', batteryRsoc: 59 } }] }],
]

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status: status, headers: { 'content-type': 'application/json' } })
}

/**
 * The reservation call, mocked. It never reaches Bicing: a real call makes a reservation that cannot be cancelled and
 * adds a strike when it runs out. `reserve=` picks the answer: `ok` (default), `aborted` (HTTP 200 with
 * status ABORTED, as captured), `http` (503), `network` (no connection) or `timeout` (no answer until the app gives up).
 */
/**
 * The unlock call, mocked: it never reaches Bicing, where it would release a real bike. `unlock=` picks the answer:
 * `ok` (default, as captured), `refused` (HTTP 200 with another code), `http` (503), `network` or `timeout`.
 */
async function mockUnlock(init: RequestInit | undefined): Promise<Response> {
  const outcome = urlParams.get('unlock') ?? 'ok'
  await new Promise((resolve) => setTimeout(resolve, 500))
  if (outcome === 'network') throw new TypeError('Network request failed (preview: unlock=network)')
  if (outcome === 'timeout') {
    return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
  }
  if (outcome === 'http') return json({ message: 'Service unavailable' }, 503)
  if (outcome === 'refused') return json({ code: 'BIKE_NOT_AVAILABLE', message: 'This bike is not available.' })
  unlocked = true
  return json({ code: 'QR_CODE_UNLOCK_REQUEST_SENT', message: 'Request sent to unlock using QR code.' })
}

async function mockReservation(init: RequestInit | undefined): Promise<Response> {
  const sent = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { stationId?: number; vehicleCategory?: string }
  const outcome = urlParams.get('reserve') ?? 'ok'
  await new Promise((resolve) => setTimeout(resolve, 350))
  const strikes = Number(urlParams.get('strikes') ?? '0') || 0
  if (outcome === 'network') throw new TypeError('Network request failed (preview: reserve=network)')
  if (outcome === 'timeout') {
    return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
  }
  if (outcome === 'http') return json({ message: 'Service unavailable' }, 503)
  if (outcome === 'aborted') return json({ reservationId: 1002, stationId: sent.stationId, reservationTimeStamp: null, reservationTtl: null, strikes: strikes, status: 'ABORTED', tripId: null, systemUid: null, vehicleCategory: sent.vehicleCategory })
  return json({ reservationId: 1001, stationId: sent.stationId, reservationTimeStamp: new Date().toISOString(), reservationTtl: 319, strikes: strikes, status: null, tripId: null, systemUid: 'preview', vehicleCategory: sent.vehicleCategory })
}

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (PUBLIC.some((prefix) => url.startsWith(prefix))) return real(`/__proxy?u=${encodeURIComponent(url)}`, init)
  if (urlParams.get('acct') === 'demo') {
    if (/\/customer\/v3\/profile\/reservations$/.test(url) && init?.method === 'POST') return mockReservation(init)
    if (/\/customer\/v3\/bikes\/[^/]+\/geofence-unlock$/.test(url) && init?.method === 'POST') return mockUnlock(init)
    if (unlocked && urlParams.get('unlockRide') === '1' && /\/customer\/v3\/profile\/trips\?open=True/.test(url)) {
      return json({ tripCount: 1, trips: [openTrip(new Date(), 'PL. CATALUNYA, 7')] })
    }
    if (/\/customer\/v3\/profile$/.test(url)) return json({ canReserve: urlParams.get('canReserve') !== '0', canRent: true, canRentElectrical: urlParams.get('canRentElectrical') !== '0' })
    for (const [pattern, body] of DEMO) if (pattern.test(url)) return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  throw new TypeError('Network request failed (web preview is offline for this host)')
}) as typeof fetch
