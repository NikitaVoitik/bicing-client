import { AVAILABILITY_URL, GBFS, MAAS } from '../config'
import { tidyName } from '../lib/format'
import { requestJson } from '../lib/http'

/** Where a station is and what it is called (GBFS station_information). */
export type StationInfo = { id: string; name: string; address: string; lat: number; lon: number; capacity: number }

/** What a station holds right now. */
export type StationLive = {
  bikes: number
  mechanical: number
  electric: number
  disabledBikes: number
  docks: number
  disabledDocks: number
  /** `IN_SERVICE`, `NOT_IN_SERVICE`, `PLANNED`, … */
  status: string
  /** When the station last reported, ms since the epoch. */
  updatedAt: number
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

export async function fetchStationInfo(): Promise<StationInfo[]> {
  const body = await requestJson<{ data?: { stations?: unknown[] } }>(`${GBFS}/station_information`)
  const out: StationInfo[] = []
  for (const raw of body.data?.stations ?? []) {
    const item = raw as Record<string, unknown>
    const id = str(item.station_id)
    if (id === '' || typeof item.lat !== 'number' || typeof item.lon !== 'number') continue
    out.push({ id: id, name: tidyName(str(item.name)), address: tidyName(str(item.address)), lat: item.lat, lon: item.lon, capacity: num(item.capacity) })
  }
  return out
}

/** Live counts from the SMOU map feed. */
export async function fetchAvailability(): Promise<Map<string, StationLive>> {
  const body = await requestJson<unknown[]>(AVAILABILITY_URL, { timeoutMs: 12000 })
  const out = new Map<string, StationLive>()
  if (Array.isArray(body) === false) throw new Error('Unexpected availability answer')
  for (const raw of body) {
    const item = raw as Record<string, unknown>
    const id = str(item.stationId)
    if (id === '') continue
    const updated = Date.parse(str(item.lastUpdate))
    out.set(id, {
      bikes: num(item.bikesAvailable),
      mechanical: num(item.mechanicalBikesAvailable),
      electric: num(item.electricBikesAvailable),
      disabledBikes: num(item.bikesDisabled),
      docks: num(item.docksAvailable),
      disabledDocks: num(item.docksDisabled),
      status: str(item.status),
      updatedAt: Number.isFinite(updated) ? updated : Date.now(),
    })
  }
  return out
}

/** Live counts from GBFS station_status: the fallback when the SMOU feed fails. */
export async function fetchGbfsStatus(): Promise<Map<string, StationLive>> {
  const body = await requestJson<{ data?: { stations?: unknown[] } }>(`${GBFS}/station_status`)
  const out = new Map<string, StationLive>()
  for (const raw of body.data?.stations ?? []) {
    const item = raw as Record<string, unknown>
    const id = str(item.station_id)
    if (id === '') continue
    let mechanical = 0
    let electric = 0
    for (const type of Array.isArray(item.vehicle_types_available) ? item.vehicle_types_available : []) {
      const entry = type as Record<string, unknown>
      const kind = str(entry.vehicle_type_id)
      if (kind === 'BOOST' || kind === 'EFIT') electric += num(entry.count)
      else mechanical += num(entry.count)
    }
    out.set(id, {
      bikes: num(item.num_bikes_available),
      mechanical: mechanical,
      electric: electric,
      disabledBikes: num(item.num_bikes_disabled),
      docks: num(item.num_docks_available),
      disabledDocks: num(item.num_docks_disabled),
      status: str(item.status) || (item.is_renting === true ? 'IN_SERVICE' : 'NOT_IN_SERVICE'),
      updatedAt: num(item.last_reported) * 1000 || Date.now(),
    })
  }
  return out
}

/**
 * The chance (0 to 1) of finding a bike at each station at `timestamp`, by station id. One call covers every station.
 * `timestamp` must be ISO-8601 (`isoMinute`): an epoch value gives HTTP 500.
 */
export async function fetchProbabilities(timestamp: string): Promise<Record<string, number>> {
  const body = await requestJson<{ data?: unknown[] }>(`${MAAS}/bicing-api/bicing-dispo/probability-predictions?timestamp=${encodeURIComponent(timestamp)}`)
  const out: Record<string, number> = {}
  for (const raw of body.data ?? []) {
    const item = raw as { station_id?: unknown; values?: { value?: unknown }[] }
    const id = str(item.station_id)
    const value = item.values?.[0]?.value
    if (id !== '' && typeof value === 'number' && Number.isFinite(value)) out[id] = Math.min(1, Math.max(0, value))
  }
  return out
}
