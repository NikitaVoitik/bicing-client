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
  /** When the live counts were fetched; 0 before the first answer (cached counts keep their own time). */
  liveAt: number
  /** Which feed the counts came from. */
  source: 'smou' | 'gbfs' | 'cache'
  /** The last refresh failed: a short reason. Cleared by the next success. */
  error?: string
  loading: boolean
}

type CachedInfo = { at: number; stations: StationInfo[] }
type CachedLive = { at: number; live: [string, StationLive][] }

const INFO_KEY = 'stations.info'
const LIVE_KEY = 'stations.live'

function initial(): StationsState {
  // Local first: the last positions and counts are on screen at once, then refreshed.
  const info = readJson<CachedInfo>(kv, INFO_KEY)
  const live = readJson<CachedLive>(kv, LIVE_KEY)
  return {
    info: new Map((info?.stations ?? []).map((station) => [station.id, station])),
    live: new Map(live?.live ?? []),
    liveAt: live?.at ?? 0,
    source: 'cache',
    loading: false,
  }
}

let state: StationsState = initial()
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

/** Fetches names and positions when the cache is missing or older than a day. */
function ensureInfo(): Promise<void> {
  const cached = readJson<CachedInfo>(kv, INFO_KEY)
  if (cached !== undefined && Date.now() - cached.at < STATION_INFO_TTL_MS && state.info.size > 0) return Promise.resolve()
  if (infoInFlight !== undefined) return infoInFlight
  infoInFlight = fetchStationInfo()
    .then((stations) => {
      if (stations.length === 0) return
      writeJson(kv, INFO_KEY, { at: Date.now(), stations: stations } satisfies CachedInfo)
      set({ info: new Map(stations.map((station) => [station.id, station])) })
    })
    .finally(() => {
      infoInFlight = undefined
    })
  return infoInFlight
}

let liveInFlight: Promise<void> | undefined

/** Refreshes live counts (SMOU feed, GBFS on failure), and names and positions when stale. */
export function refreshStations(): Promise<void> {
  if (liveInFlight !== undefined) return liveInFlight
  set({ loading: true })
  liveInFlight = (async () => {
    const infoDone = ensureInfo().catch((error: unknown) => {
      // Positions from the cache still draw the map; only a first launch has nothing.
      if (state.info.size === 0) throw error
    })
    let live: Map<string, StationLive>
    let source: StationsState['source']
    try {
      live = await fetchAvailability()
      source = 'smou'
    } catch {
      live = await fetchGbfsStatus()
      source = 'gbfs'
    }
    const at = Date.now()
    writeJson(kv, LIVE_KEY, { at: at, live: [...live.entries()] } satisfies CachedLive)
    set({ live: live, liveAt: at, source: source, error: undefined })
    await infoDone
  })()
    .catch((error: unknown) => {
      set({ error: errorLine(error) })
    })
    .finally(() => {
      liveInFlight = undefined
      set({ loading: false })
    })
  return liveInFlight
}

// Polling is shared: every screen that shows counts asks for it, and it runs while at least one does.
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
    // Back from the background: counts are likely stale, refresh at once.
    void refreshStations()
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
