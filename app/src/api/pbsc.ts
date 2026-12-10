import { PBSC, PBSC_API_KEY } from '../config'
import { tidyName } from '../lib/format'
import { HttpError, NetworkError, type RequestOptions } from '../lib/http'
import { authedRequest, SignedOutError } from './session'

/**
 * The PBSC customer API (`customer/v3`), which holds rides, keys and plans. It takes the SMOU bearer token plus the
 * app's static `x-api-key`. Every PBSC call (rides, keys, plans, reservations) goes through here.
 */
export function pbscRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return authedRequest<T>(`${PBSC}${path}`, { ...options, headers: { ...options.headers, 'x-api-key': PBSC_API_KEY } })
}

/** A Bicing card or virtual key. */
export type BicingKey = { id: string; type: string; status: string }

export type Subscription = { id: string; planName: string; type: string; status: string; startTime?: number; endTime?: number; maxBikes?: number; autoRenew?: boolean }

function str(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

/** Epoch seconds, epoch ms or an ISO string to ms; `undefined` otherwise. */
export function toMs(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value < 1e12 ? value * 1000 : value
  if (typeof value === 'string' && value.length > 0) {
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return parsed
    const numeric = Number(value)
    if (Number.isFinite(numeric) && numeric > 0) return numeric < 1e12 ? numeric * 1000 : numeric
  }
  return undefined
}

function list(body: unknown, keys: string[]): unknown[] {
  if (Array.isArray(body)) return body
  if (typeof body === 'object' && body !== null) {
    for (const key of keys) {
      const value = (body as Record<string, unknown>)[key]
      if (Array.isArray(value)) return value
    }
  }
  return []
}

export async function fetchKeys(): Promise<BicingKey[]> {
  const body = await pbscRequest<unknown>('/profile/keys')
  return list(body, ['keys', 'data']).map((raw, index) => {
    const item = raw as Record<string, unknown>
    return { id: str(item.msnbc) || str(item.msnemb) || String(index), type: str(item.type), status: str(item.activationStatus) }
  })
}

export async function fetchSubscriptions(): Promise<Subscription[]> {
  const body = await pbscRequest<unknown>('/profile/subscriptions')
  return list(body, ['subscriptions', 'data']).map((raw, index) => {
    const item = raw as Record<string, unknown>
    return {
      id: str(item.id) || String(index),
      planName: str(item.planName),
      type: str(item.type),
      status: str(item.status),
      startTime: toMs(item.startTime),
      endTime: toMs(item.endTime),
      maxBikes: typeof item.maxBikes === 'number' ? item.maxBikes : undefined,
      autoRenew: typeof item.autoRenew === 'boolean' ? item.autoRenew : undefined,
    }
  })
}

/**
 * A ride. No trip has been seen with data yet, so every field is read from several likely names and may be missing;
 * `raw` keeps the object as it came.
 */
export type Trip = {
  id: string
  startedAt?: number
  endedAt?: number
  fromStation?: string
  toStation?: string
  durationSeconds?: number
  /** e.g. ebike or mechanical, when the trip says. */
  bikeType?: string
  raw: unknown
}

function pick(item: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const value = item[key]
    if (value !== undefined && value !== null && value !== '') return value
  }
  return undefined
}

/** A station named in a trip, as a string id or name, or an object holding one. */
function stationLabel(value: unknown): string | undefined {
  if (typeof value === 'string' || typeof value === 'number') return tidyName(String(value))
  if (typeof value === 'object' && value !== null) {
    const inner = pick(value as Record<string, unknown>, ['name', 'stationName', 'id', 'stationId', 'station_id'])
    if (typeof inner === 'string' || typeof inner === 'number') return tidyName(String(inner))
  }
  return undefined
}

export function decodeTrip(raw: unknown, index: number): Trip {
  const item = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const startedAt = toMs(pick(item, ['startTime', 'start_time', 'startDate', 'start', 'checkoutTime', 'startedAt', 'beginTime']))
  const endedAt = toMs(pick(item, ['endTime', 'end_time', 'endDate', 'end', 'checkinTime', 'endedAt', 'finishTime']))
  const duration = pick(item, ['duration', 'durationSeconds', 'duration_seconds', 'tripDuration', 'elapsedTime'])
  let durationSeconds = typeof duration === 'number' && Number.isFinite(duration) ? duration : undefined
  // A duration far larger than the trip's span is in milliseconds.
  if (durationSeconds !== undefined && startedAt !== undefined && endedAt !== undefined && durationSeconds > ((endedAt - startedAt) / 1000) * 10) durationSeconds /= 1000
  if (durationSeconds === undefined && startedAt !== undefined && endedAt !== undefined) durationSeconds = (endedAt - startedAt) / 1000
  const bike = pick(item, ['bikeType', 'vehicleType', 'bike_type', 'vehicle_type_id'])
  return {
    id: str(pick(item, ['id', 'tripId', 'trip_id', 'rentalId'])) || `${startedAt ?? 'trip'}-${index}`,
    startedAt: startedAt,
    endedAt: endedAt,
    fromStation: stationLabel(pick(item, ['startStation', 'start_station', 'fromStation', 'startStationName', 'startStationId', 'origin'])),
    toStation: stationLabel(pick(item, ['endStation', 'end_station', 'toStation', 'endStationName', 'endStationId', 'destination'])),
    durationSeconds: durationSeconds,
    bikeType: typeof bike === 'string' ? bike : undefined,
    raw: raw,
  }
}

export type TripsAnswer = { count: number; trips: Trip[]; raw: unknown[] }

/** `customer/v3/profile/trips`. `open`: only a ride in progress. */
export async function fetchTrips(open: boolean): Promise<TripsAnswer> {
  const body = await pbscRequest<unknown>(`/profile/trips?${open ? 'open=True&' : ''}period=thismonth`)
  const raw = list(body, ['trips', 'data'])
  const countValue = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).tripCount : undefined
  return { count: typeof countValue === 'number' ? countValue : raw.length, trips: raw.map(decodeTrip), raw: raw }
}

// ---- profile and reservation (docs/API.md, section 5) ----

/** What `GET /customer/v3/profile` says the owner may do. `undefined` when the answer did not say. */
export type PbscProfile = { canReserve?: boolean; canRent?: boolean; canRentElectrical?: boolean }

function flag(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

export async function fetchProfile(): Promise<PbscProfile> {
  const body = await pbscRequest<Record<string, unknown> | undefined>('/profile')
  const item = body ?? {}
  return { canReserve: flag(item.canReserve), canRent: flag(item.canRent), canRentElectrical: flag(item.canRentElectrical) }
}

export type VehicleCategory = 'ELECTRICAL_BIKE' | 'MECHANICAL_BIKE'

/** A bike held at a station. There is no cancel and no way to read it back, so the app keeps it itself. */
export type Reservation = {
  id: string
  stationId: string
  category: VehicleCategory
  /** When the server made it, ms since the epoch. */
  madeAt: number
  /** How long it holds, in seconds (319 when captured). */
  ttlSeconds: number
  /** When it runs out on this phone's clock, ms since the epoch. */
  expiresAt: number
  /** Reservations that ran out unused, as the server counted them with this answer. */
  strikes?: number
}

export type ReserveFailure =
  /** HTTP 200 with `status` set (seen: `ABORTED`) or no TTL: Bicing refused, without a reason. */
  | { ok: false; kind: 'aborted'; status: string; strikes?: number }
  /** A non-2xx answer, or no session (`status` 401). */
  | { ok: false; kind: 'http'; status: number; message: string }
  /**
   * No answer. `timedOut`: the request was sent and nothing came back in time, so the server may still have made the
   * reservation.
   */
  | { ok: false; kind: 'network'; timedOut: boolean; message: string }

export type ReserveResult = { ok: true; reservation: Reservation } | ReserveFailure

/** A server clock this far from the phone's is not trusted for the countdown; the phone's receipt time is used. */
const CLOCK_SKEW_MS = 60 * 1000

/**
 * Reads a `POST /profile/reservations` answer. Success is `status == null` with a TTL; anything else is a refusal,
 * even though it comes as HTTP 200 (docs/API.md, section 5).
 */
export function decodeReservation(body: unknown, sent: { stationId: string; category: VehicleCategory }, receivedAt: number): ReserveResult {
  const item = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
  const strikes = typeof item.strikes === 'number' && Number.isFinite(item.strikes) ? item.strikes : undefined
  const ttl = typeof item.reservationTtl === 'number' && Number.isFinite(item.reservationTtl) && item.reservationTtl > 0 ? item.reservationTtl : undefined
  const status = item.status
  if ((status !== null && status !== undefined) || ttl === undefined) {
    return { ok: false, kind: 'aborted', status: typeof status === 'string' && status !== '' ? status : 'NO_TTL', strikes: strikes }
  }
  const server = toMs(item.reservationTimeStamp)
  const madeAt = server !== undefined && Math.abs(server - receivedAt) <= CLOCK_SKEW_MS ? server : receivedAt
  const category = item.vehicleCategory === 'ELECTRICAL_BIKE' || item.vehicleCategory === 'MECHANICAL_BIKE' ? item.vehicleCategory : sent.category
  return {
    ok: true,
    reservation: {
      id: str(item.reservationId) || `${sent.stationId}-${receivedAt}`,
      stationId: str(item.stationId) || sent.stationId,
      category: category,
      madeAt: madeAt,
      ttlSeconds: ttl,
      expiresAt: madeAt + ttl * 1000,
      strikes: strikes,
    },
  }
}

/**
 * Reserves a bike: `POST /customer/v3/profile/reservations`. This makes a real reservation that cannot be cancelled,
 * and one that runs out unused adds a strike to the account. Never call it from tests or the web preview's live mode.
 */
export async function reserveBike(stationId: string, category: VehicleCategory): Promise<ReserveResult> {
  const numeric = Number(stationId)
  if (Number.isInteger(numeric) === false) return { ok: false, kind: 'http', status: 400, message: 'Not a Bicing station number' }
  try {
    const body = await pbscRequest<unknown>('/profile/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stationId: numeric, vehicleCategory: category }),
      timeoutMs: 15000,
    })
    return decodeReservation(body, { stationId: stationId, category: category }, Date.now())
  } catch (error) {
    if (error instanceof SignedOutError) return { ok: false, kind: 'http', status: 401, message: 'Not logged in' }
    if (error instanceof HttpError) return { ok: false, kind: 'http', status: error.status, message: error.message }
    if (error instanceof NetworkError) return { ok: false, kind: 'network', timedOut: error.timedOut, message: error.message }
    return { ok: false, kind: 'network', timedOut: false, message: error instanceof Error ? error.message : 'Something went wrong' }
  }
}

// ---- unlock (docs/API.md, section 6) ----

/** The one answer seen to an unlock that went through. */
export const UNLOCK_SENT = 'QR_CODE_UNLOCK_REQUEST_SENT'

export type UnlockResult =
  /** Bicing passed the request on to the bike. It does not say the bike opened: a ride showing up does. */
  | { ok: true; code: string }
  /** Bicing answered, and said no (a code other than the one seen on success). `message` is Bicing's own text. */
  | { ok: false; kind: 'refused'; status: number; code: string; message: string }
  /** A non-2xx answer without a code, or no session (`status` 401). */
  | { ok: false; kind: 'http'; status: number; message: string }
  /** No answer. `timedOut`: the request went out, so the bike may still open. */
  | { ok: false; kind: 'network'; timedOut: boolean; message: string }

function codeAndMessage(body: unknown): { code?: string; message?: string } {
  if (typeof body !== 'object' || body === null) return {}
  const item = body as Record<string, unknown>
  const code = typeof item.code === 'string' && item.code !== '' ? item.code : typeof item.errorCode === 'string' && item.errorCode !== '' ? item.errorCode : undefined
  const message = typeof item.message === 'string' && item.message !== '' ? item.message : undefined
  return { code: code, message: message }
}

/** Reads a 2xx answer to `geofence-unlock`. Only the code seen on success counts as sent. */
export function decodeUnlock(body: unknown, status = 200): UnlockResult {
  const { code, message } = codeAndMessage(body)
  if (code === UNLOCK_SENT) return { ok: true, code: code }
  return { ok: false, kind: 'refused', status: status, code: code ?? 'NO_CODE', message: message ?? 'Bicing did not say why.' }
}

/**
 * Unlocks a bike: `POST /customer/v3/bikes/{bikeId}/geofence-unlock` with the phone's position. This releases a real
 * bike and starts a ride. Never call it from tests or the web preview's live mode.
 */
export async function unlockBike(bikeId: string, at: { lat: number; lon: number }): Promise<UnlockResult> {
  try {
    const body = await pbscRequest<unknown>(`/bikes/${encodeURIComponent(bikeId)}/geofence-unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ latitude: at.lat, longitude: at.lon, bluetoothMacList: [] }),
      timeoutMs: 20000,
    })
    return decodeUnlock(body)
  } catch (error) {
    if (error instanceof SignedOutError) return { ok: false, kind: 'http', status: 401, message: 'Not logged in' }
    if (error instanceof HttpError) {
      const { code, message } = codeAndMessage(error.body)
      if (code !== undefined) return { ok: false, kind: 'refused', status: error.status, code: code, message: message ?? error.message }
      return { ok: false, kind: 'http', status: error.status, message: error.message }
    }
    if (error instanceof NetworkError) return { ok: false, kind: 'network', timedOut: error.timedOut, message: error.message }
    return { ok: false, kind: 'network', timedOut: false, message: error instanceof Error ? error.message : 'Something went wrong' }
  }
}
