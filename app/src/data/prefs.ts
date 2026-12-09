import { useSyncExternalStore } from 'react'
import { kv } from '../lib/storage'
import type { MapMode } from './stations'

export type MapPrefs = { mode: MapMode; ebikesOnly: boolean }

function read(): MapPrefs {
  return { mode: kv.getString('map.mode') === 'docks' ? 'docks' : 'bikes', ebikesOnly: kv.getBoolean('map.ebikesOnly') === true }
}

let prefs = read()
const listeners = new Set<() => void>()

export function setMapPrefs(next: Partial<MapPrefs>): void {
  prefs = { ...prefs, ...next }
  kv.set('map.mode', prefs.mode)
  kv.set('map.ebikesOnly', prefs.ebikesOnly)
  for (const listener of [...listeners]) listener()
}

/** Bikes or docks, and the e-bikes-only filter. Shared by the map and the favourites. */
export function useMapPrefs(): MapPrefs {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => prefs,
  )
}
