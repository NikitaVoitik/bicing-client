import { useEffect, useSyncExternalStore } from 'react'
import { fetchAvailability, fetchGbfsStatus, fetchStationInfo, type StationInfo, type StationLive } from '../api/public'
import { LIVE_REFRESH_MS, STATION_INFO_TTL_MS } from '../config'
import { errorLine } from '../lib/http'
import { kv, readJson, writeJson } from '../lib/storage'
import { onActiveChange } from './foreground'

export type { StationInfo, StationLive }

export type StationsState = {
  info: ReadonlyMap<string, StationInfo>
  live: ReadonlyMap<string, StationLive>
  /** When the live counts were fetched (the cached counts keep their own time); 0 when there are none. */
  liveAt: number
  /** Which feed the counts came from. */
  source: 'smou' | 'gbfs' | 'cache'
  /** The last refresh failed: a short reason. Cleared by the next success. */
  error?: string
  /** Only while nothing is on screen yet (first launch). */
  loading: boolean
}

// Compact rows: the cache is read and parsed before the first frame, so it is kept small.
type InfoRow = [id: string, name: string, address: string, lat: number, lon: number, capacity: number]
type LiveRow = [id: string, bikes: number, mechanical: number, electric: number, disabledBikes: number, docks: number, disabledDocks: number, status: string, updatedAt: number]
type CachedInfo = { at: number; rows: InfoRow[] }
type CachedLive = { at: number; rows: LiveRow[] }

const INFO_KEY = 'stations.info.v2'
const LIVE_KEY = 'stations.live.v2'
/** The first version's keys (objects with field names), read once on upgrade so it opens with the old cache. */
const OLD_INFO_KEY = 'stations.info'
const OLD_LIVE_KEY = 'stations.live'

function readInfo(): { at: number; info: Map<string, StationInfo> } {
  const cached = readJson<CachedInfo>(kv, INFO_KEY)
  if (cached !== undefined) return { at: cached.at, info: new Map(cached.rows.map(([id, name, address, lat, lon, capacity]) => [id, { id, name, address, lat, lon, capacity }])) }
  const old = readJson<{ at: number; stations: StationInfo[] }>(kv, OLD_INFO_KEY)
  kv.remove(OLD_INFO_KEY)
  // Kept with time 0 so it draws now and is fetched again at once.
  return { at: 0, info: new Map((old?.stations ?? []).map((station) => [station.id, station])) }
}

function readLive(): { at: number; live: Map<string, StationLive> } {
  const cached = readJson<CachedLive>(kv, LIVE_KEY)
  if (cached !== undefined) return { at: cached.at, live: new Map(cached.rows.map(([id, bikes, mechanical, electric, disabledBikes, docks, disabledDocks, status, updatedAt]) => [id, { bikes, mechanical, electric, disabledBikes, docks, disabledDocks, status, updatedAt }])) }
  const old = readJson<{ at: number; live: [string, StationLive][] }>(kv, OLD_LIVE_KEY)
  kv.remove(OLD_LIVE_KEY)
  return { at: old?.at ?? 0, live: new Map(old?.live ?? []) }
}

function writeInfo(at: number, info: readonly StationInfo[]): void {
  writeJson(kv, INFO_KEY, { at: at, rows: info.map((s) => [s.id, s.name, s.address, s.lat, s.lon, s.capacity]) } satisfies CachedInfo)
}

function writeLive(at: number, live: ReadonlyMap<string, StationLive>): void {
  const rows: LiveRow[] = []
  for (const [id, s] of live) rows.push([id, s.bikes, s.mechanical, s.electric, s.disabledBikes, s.docks, s.disabledDocks, s.status, s.updatedAt])
  writeJson(kv, LIVE_KEY, { at: at, rows: rows } satisfies CachedLive)
}

// Local first: the last positions and counts are on screen at once, then refreshed.
const cachedInfo = readInfo()
const cachedLive = readLive()
/** When names and positions were fetched; kept in memory so a refresh never re-reads the cache. */
let infoAt = cachedInfo.at

let state: StationsState = { info: cachedInfo.info, live: cachedLive.live, liveAt: cachedLive.at, source: 'cache', loading: false }
const listeners = new Set<() => void>()

function set(next: Partial<StationsState>): void {
  state = { ...state, ...next }
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getStations(): StationsState {
  return state
}

export function useStations(): StationsState {
  return useSyncExternalStore(subscribe, getStations)
}

let infoInFlight: Promise<void> | undefined

/** Fetches names and positions only when there are none or they are older than a day. */
function ensureInfo(): Promise<void> {
  if (state.info.size > 0 && Date.now() - infoAt < STATION_INFO_TTL_MS) return Promise.resolve()
  if (infoInFlight !== undefined) return infoInFlight
  infoInFlight = fetchStationInfo()
    .then((stations) => {
      if (stations.length === 0) return
      infoAt = Date.now()
      writeInfo(infoAt, stations)
      set({ info: new Map(stations.map((station) => [station.id, station])) })
    })
    .finally(() => {
      infoInFlight = undefined
    })
  return infoInFlight
}

function sameLive(a: StationLive, b: StationLive): boolean {
  return a.bikes === b.bikes && a.mechanical === b.mechanical && a.electric === b.electric && a.disabledBikes === b.disabledBikes && a.docks === b.docks && a.disabledDocks === b.disabledDocks && a.status === b.status && a.updatedAt === b.updatedAt
}

/** Keeps the previous object for every station that did not change, so the map and rows skip them by identity. */
function merge(previous: ReadonlyMap<string, StationLive>, next: Map<string, StationLive>): Map<string, StationLive> {
  for (const [id, value] of next) {
    const before = previous.get(id)
    if (before !== undefined && sameLive(before, value)) next.set(id, before)
  }
  return next
}

let liveInFlight: Promise<void> | undefined

/** Whether a refresh is under way; resolves when it ends (never rejects). */
export function stationsSettled(): Promise<void> {
  return liveInFlight ?? Promise.resolve()
}

/**
 * Refreshes live counts, and names and positions when stale, in parallel. Counts come from GBFS station_status: about
 * 10 KB gzipped against 120 KB for the SMOU feed (sent uncompressed), and fresher. The SMOU feed is the fallback.
 */
export function refreshStations(): Promise<void> {
  if (liveInFlight !== undefined) return liveInFlight
  if (state.live.size === 0 && state.loading === false) set({ loading: true })
  liveInFlight = (async () => {
    const infoDone = ensureInfo().catch((error: unknown) => {
      // Positions from the cache still draw the map; only a first launch has nothing.
      if (state.info.size === 0) throw error
    })
    let live: Map<string, StationLive>
    let source: StationsState['source']
    try {
      live = await fetchGbfsStatus()
      if (live.size === 0) throw new Error('No stations in station_status')
      source = 'gbfs'
    } catch {
      live = await fetchAvailability()
      source = 'smou'
    }
    const at = Date.now()
    live = merge(state.live, live)
    writeLive(at, live)
    set({ live: live, liveAt: at, source: source, error: undefined, loading: false })
    await infoDone
  })()
    .catch((error: unknown) => {
      set({ error: errorLine(error), loading: false })
    })
    .finally(() => {
      liveInFlight = undefined
    })
  return liveInFlight
}

// Polling is shared: every screen that shows counts asks for it, and it runs while at least one does, in the foreground.
let watchers = 0
let timer: ReturnType<typeof setInterval> | undefined

function startTimer(): void {
  if (timer !== undefined) return
  timer = setInterval(() => void refreshStations(), LIVE_REFRESH_MS)
}

function stopTimer(): void {
  if (timer === undefined) return
  clearInterval(timer)
  timer = undefined
}

onActiveChange((active) => {
  if (watchers === 0) return
  if (active) {
    // Back from the background: refresh at once if the counts are older than half a period.
    if (Date.now() - state.liveAt > LIVE_REFRESH_MS / 2) void refreshStations()
    startTimer()
  } else stopTimer()
})

/** Keeps live counts refreshing every 30 s while `active` (the screen showing them is on screen). */
export function useLiveRefresh(active: boolean): void {
  useEffect(() => {
    if (active === false) return
    watchers += 1
    if (Date.now() - state.liveAt > LIVE_REFRESH_MS / 2) void refreshStations()
    startTimer()
    return () => {
      watchers -= 1
      if (watchers === 0) stopTimer()
    }
  }, [active])
}

/** The station a pin colour and count describe in the current mode. */
export type MapMode = 'bikes' | 'docks'

export function isInService(live: StationLive | undefined): boolean {
  return live !== undefined && live.status === 'IN_SERVICE'
}

/** The number a station shows for a mode: bikes (or e-bikes only) or free docks. */
export function countFor(live: StationLive | undefined, mode: MapMode, ebikesOnly: boolean): number {
  if (live === undefined) return 0
  if (mode === 'docks') return live.docks
  return ebikesOnly ? live.electric : live.bikes
}
