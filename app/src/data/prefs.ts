import { useSyncExternalStore } from 'react'
import { kv } from '../lib/storage'
import type { BikeType } from './ranking'
import type { MapMode } from './stations'

export type { BikeType }

/** What the map shows at launch: the map alone, or the nearby sheet half open on one of its lists. */
export type LaunchView = 'map' | 'bestbet' | 'nearest'

/** How far Best bet looks, in minutes on foot. */
export type WalkLimit = 5 | 10 | 15

export type Prefs = {
  /** Bikes or docks on the map. A ride switches it to docks and back. */
  mode: MapMode
  /** The bike the owner wants: the ring number, Best bet, list counts and the category Reserve asks for. */
  bikeType: BikeType
  launchView: LaunchView
  walkLimit: WalkLimit
}

function readBikeType(): BikeType {
  const kept = kv.getString('prefs.bikeType')
  if (kept === 'any' || kept === 'ebike' || kept === 'mechanical') return kept
  // The first version had an "E-bikes only" switch on the map.
  return kv.getBoolean('map.ebikesOnly') === true ? 'ebike' : 'any'
}

function read(): Prefs {
  const launch = kv.getString('prefs.launchView')
  const walk = kv.getNumber('prefs.walkLimit')
  return {
    mode: kv.getString('map.mode') === 'docks' ? 'docks' : 'bikes',
    bikeType: readBikeType(),
    launchView: launch === 'bestbet' || launch === 'nearest' ? launch : 'map',
    walkLimit: walk === 5 || walk === 15 ? walk : 10,
  }
}

let prefs = read()
const listeners = new Set<() => void>()

export function getPrefs(): Prefs {
  return prefs
}

export function setPrefs(next: Partial<Prefs>): void {
  const merged = { ...prefs, ...next }
  if (merged.mode === prefs.mode && merged.bikeType === prefs.bikeType && merged.launchView === prefs.launchView && merged.walkLimit === prefs.walkLimit) return
  prefs = merged
  kv.set('map.mode', prefs.mode)
  kv.set('prefs.bikeType', prefs.bikeType)
  kv.set('prefs.launchView', prefs.launchView)
  kv.set('prefs.walkLimit', prefs.walkLimit)
  for (const listener of [...listeners]) listener()
}

/** The map mode, bike type, launch view and walking limit. Shared by the map, its sheet, the station sheet and Account. */
export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => prefs,
  )
}
