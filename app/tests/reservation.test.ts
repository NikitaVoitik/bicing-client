// The reservation call's typed result. `fetch` is replaced for the whole file: nothing here reaches Bicing (a real call
// makes a reservation that cannot be cancelled). Run: `bun test` in app/.
import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test'

const SESSION = JSON.stringify({ accessToken: 'test-token', refreshToken: 'test-refresh', userId: 'test', email: 'test@example.com', expiresAt: Date.now() + 3600000 })

mock.module('app-bicingkit', () => ({
  Device: { secureGet: () => SESSION, secureSet: () => true, secureRemove: () => undefined, modelIdentifier: () => 'iPhone14,5' },
}))
mock.module('nitro-mmkv', () => ({
  MMKV: class {
    private data = new Map<string, unknown>()
    set(key: string, value: unknown) {
      this.data.set(key, value)
    }
    getString(key: string) {
      const value = this.data.get(key)
      return typeof value === 'string' ? value : undefined
    }
    getBoolean(key: string) {
      const value = this.data.get(key)
      return typeof value === 'boolean' ? value : undefined
    }
    getNumber(key: string) {
      const value = this.data.get(key)
      return typeof value === 'number' ? value : undefined
    }
    remove(key: string) {
      this.data.delete(key)
    }
  },
}))

const { decodeReservation, decodeTrip, reserveBike } = await import('../src/api/pbsc')

type Answer = () => Promise<Response>
let answer: Answer = () => Promise.reject(new Error('no answer set'))
const sent: { url: string; init?: RequestInit }[] = []
const realFetch = globalThis.fetch

beforeAll(() => {
  globalThis.fetch = ((url: string, init?: RequestInit) => {
    sent.push({ url: String(url), init: init })
    return answer()
  }) as typeof fetch
})
afterAll(() => {
  globalThis.fetch = realFetch
})

const json = (body: unknown, status = 200) => () => Promise.resolve(new Response(JSON.stringify(body), { status: status }))

describe('decodeReservation', () => {
  const ask = { stationId: '281', category: 'ELECTRICAL_BIKE' as const }
  test('success: status null and a TTL', () => {
    const at = Date.parse('2026-12-10T07:50:22.16Z')
    const result = decodeReservation({ reservationId: 1, stationId: 281, reservationTimeStamp: '2026-12-10T07:50:22.16Z', reservationTtl: 319, strikes: 0, status: null, systemUid: 'x', vehicleCategory: 'ELECTRICAL_BIKE' }, ask, at + 400)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.reservation.expiresAt).toBe(at + 319000)
      expect(result.reservation.stationId).toBe('281')
      expect(result.reservation.strikes).toBe(0)
    }
  })
  test('HTTP 200 with status ABORTED is a refusal', () => {
    const result = decodeReservation({ reservationId: 2, stationId: 505, reservationTtl: null, strikes: 1, status: 'ABORTED', systemUid: null }, ask, Date.now())
    expect(result).toEqual({ ok: false, kind: 'aborted', status: 'ABORTED', strikes: 1 })
  })
  test('a null TTL without a status is a refusal too', () => {
    const result = decodeReservation({ status: null, reservationTtl: null }, ask, Date.now())
    expect(result.ok).toBe(false)
    if (result.ok === false) expect(result.kind).toBe('aborted')
  })
  test('a server clock far off is replaced by the receipt time', () => {
    const now = Date.parse('2026-12-10T08:00:00Z')
    const result = decodeReservation({ reservationTimeStamp: '2026-12-10T07:40:00Z', reservationTtl: 319, status: null }, ask, now)
    expect(result.ok && result.reservation.expiresAt).toBe(now + 319000)
  })
})

describe('reserveBike', () => {
  test('sends the captured body and headers', async () => {
    answer = json({ reservationId: 3, stationId: 63, reservationTimeStamp: new Date().toISOString(), reservationTtl: 319, strikes: 0, status: null })
    const result = await reserveBike('63', 'MECHANICAL_BIKE')
    expect(result.ok).toBe(true)
    const last = sent.at(-1)
    expect(last?.url).toBe('https://barcelona.publicbikesystem.net/customer/v3/profile/reservations')
    expect(last?.init?.method).toBe('POST')
    expect(JSON.parse(String(last?.init?.body))).toEqual({ stationId: 63, vehicleCategory: 'MECHANICAL_BIKE' })
    const headers = last?.init?.headers as Record<string, string>
    expect(headers['x-api-key']).toBeTruthy()
    expect(headers.Authorization).toBe('Bearer test-token')
  })
  test('an aborted answer', async () => {
    answer = json({ reservationTtl: null, strikes: 1, status: 'ABORTED' })
    expect(await reserveBike('63', 'ELECTRICAL_BIKE')).toEqual({ ok: false, kind: 'aborted', status: 'ABORTED', strikes: 1 })
  })
  test('a non-2xx answer', async () => {
    answer = json({ message: 'Station not available' }, 409)
    expect(await reserveBike('63', 'ELECTRICAL_BIKE')).toEqual({ ok: false, kind: 'http', status: 409, message: 'Station not available' })
  })
  test('no connection', async () => {
    answer = () => Promise.reject(new TypeError('Network request failed'))
    const result = await reserveBike('63', 'ELECTRICAL_BIKE')
    expect(result).toEqual({ ok: false, kind: 'network', timedOut: false, message: 'Network request failed' })
  })
})

describe('the reservation store', () => {
  test('keeps the held bike, refuses a second one without a call, and records a refusal', async () => {
    const store = await import('../src/data/reservation')
    answer = json({ reservationId: 4, stationId: 63, reservationTimeStamp: new Date().toISOString(), reservationTtl: 319, strikes: 2, status: null })
    expect(await store.reserve('63', 'ELECTRICAL_BIKE')).toEqual({ ok: true })
    expect(store.getReservation().active?.stationId).toBe('63')
    expect(store.getReservation().strikes?.count).toBe(2)
    const calls = sent.length
    expect(await store.reserve('64', 'ELECTRICAL_BIKE')).toEqual({ ok: false })
    expect(sent.length).toBe(calls)
    store.reservationUsed()
    expect(store.getReservation().active).toBeUndefined()
    answer = json({ reservationTtl: null, strikes: 3, status: 'ABORTED' })
    expect(await store.reserve('65', 'MECHANICAL_BIKE')).toEqual({ ok: false })
    expect(store.getReservation().failure?.error.kind).toBe('aborted')
    expect(store.getReservation().strikes?.count).toBe(3)
    store.clearReservation()
  })
})

// Rides live in this file too: Bun's module mocks are shared by every test file, so a second file's stand-ins would
// replace the ones above.
// Shaped like the trips captured on 2026-12-10 (docs/API.md, section 7), with other stations and ids.
const bike = { id: 3000, obcn: '1721', qrCode: 'aa11bb22cc', model: 'BOOST', propulsionType: 'ELECTRIC_ASSIST', batteryRsoc: 82.0, latitude: 0.0, longitude: 0.0 }
const open = { tripId: 1001, bikeId: 3000, startTime: '2026-12-10T19:28:20Z', startStationName: 'PL. CATALUNYA, 7', startStationId: 1, endTime: null, endStationName: null, endStationId: null, duration: 0, price: 0.0, open: true, canEndRideNow: false, bikeQrCode: 'aa11bb22cc', bike: bike }
const ended = { ...open, endTime: '2026-12-10T19:49:11Z', endStationName: 'C/ MARINA, 199', endStationId: 2, duration: 1251, price: 0.4, open: false, finalPrice: 0.4, bike: { ...bike, batteryRsoc: 59.0 } }

describe('decodeTrip', () => {
  test('an open trip: no duration or price yet, the bike and where it started', () => {
    const trip = decodeTrip(open, 0)
    expect(trip.id).toBe('1001')
    expect(trip.open).toBe(true)
    expect(trip.startedAt).toBe(Date.parse('2026-12-10T19:28:20Z'))
    expect(trip.endedAt).toBeUndefined()
    expect(trip.durationSeconds).toBeUndefined()
    expect(trip.price).toBeUndefined()
    expect(trip.bikeNumber).toBe('1721')
    expect(trip.bikeType).toBe('ebike')
    expect(trip.battery).toBe(82)
    expect(trip.fromStation).toBeDefined()
    expect(trip.toStation).toBeUndefined()
  })
  test('an ended trip: duration in seconds, price, both stations', () => {
    const trip = decodeTrip(ended, 0)
    expect(trip.open).toBe(false)
    expect(trip.durationSeconds).toBe(1251)
    expect(trip.price).toBe(0.4)
    expect(trip.endedAt).toBe(Date.parse('2026-12-10T19:49:11Z'))
    expect(trip.toStation).toBeDefined()
  })
  test('a trip without the open flag is open until it has an end time', () => {
    const { open: _drop, ...rest } = ended
    expect(decodeTrip(rest, 0).open).toBe(false)
    const { open: _drop2, ...restOpen } = open
    expect(decodeTrip(restOpen, 0).open).toBe(true)
  })
})
