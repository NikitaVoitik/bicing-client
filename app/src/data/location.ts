import { useSyncExternalStore } from 'react'
import { Location, type LocationPermission } from 'app-bicingkit'
import type { LatLon } from '../lib/geo'

export type LocationState = { permission: LocationPermission; position: (LatLon & { at: number }) | undefined }

function readPermission(): LocationPermission {
  try {
    return Location.getPermission()
  } catch {
    return 'denied'
  }
}

let state: LocationState = { permission: readPermission(), position: undefined }
const listeners = new Set<() => void>()

function set(next: Partial<LocationState>): void {
  state = { ...state, ...next }
  for (const listener of [...listeners]) listener()
}

export function getLocation(): LocationState {
  return state
}

export function useLocation(): LocationState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getLocation,
  )
}

/** Asks for permission when it was never asked, then reads the position. Resolves with it, or `undefined`. */
export async function locate(): Promise<LatLon | undefined> {
  let permission = readPermission()
  if (permission === 'undetermined') permission = await Location.requestPermission()
  if (permission !== state.permission) set({ permission: permission })
  if (permission !== 'granted') return undefined
  try {
    const fix = await Location.currentPosition()
    const position = { lat: fix.latitude, lon: fix.longitude, at: fix.timestamp }
    set({ position: position })
    return position
  } catch {
    return state.position
  }
}
