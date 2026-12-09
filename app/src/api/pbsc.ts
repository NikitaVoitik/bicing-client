import { PBSC, PBSC_API_KEY } from '../config'
import type { RequestOptions } from '../lib/http'
import { authedRequest } from './session'

/**
 * The PBSC customer API (`customer/v3`), which holds rides, keys and plans. It takes the SMOU bearer token plus the
 * app's static `x-api-key`. Any later PBSC call (unlock, reservation) goes through here.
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
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (typeof value === 'object' && value !== null) {
    const inner = pick(value as Record<string, unknown>, ['name', 'stationName', 'id', 'stationId', 'station_id'])
    if (typeof inner === 'string' || typeof inner === 'number') return String(inner)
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
