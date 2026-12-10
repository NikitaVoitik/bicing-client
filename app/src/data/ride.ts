import { useSyncExternalStore } from 'react'
import { fetchTrips, type Trip } from '../api/pbsc'
import { getSession, SignedOutError } from '../api/session'
import { IS_DEV, RIDE_POLL_MS } from '../config'
import { kv } from '../lib/storage'
import { isActive, onActiveChange } from './foreground'

/**
 * Watches for a ride in progress: `customer/v3/profile/trips?open=True` every 15 s while logged in and in the
 * foreground, as the SMOU app does.
 */

export type RideState = { open: Trip | undefined; checkedAt: number }

let state: RideState = { open: undefined, checkedAt: 0 }
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined
let inFlight = false
/** When the last answer came; kept apart from `state` so an unchanged answer leaves the snapshot as it is. */
let lastCheck = 0

/** Emits only when the open ride changed, so a poll that finds the same answer re-renders nothing. */
function set(next: RideState): void {
  const same = next.open === state.open || (next.open !== undefined && state.open !== undefined && next.open.id === state.open.id && next.open.endedAt === state.open.endedAt && next.open.toStation === state.open.toStation)
  lastCheck = next.checkedAt
  if (same) return
  state = next
  for (const listener of [...listeners]) listener()
}

export function useRide(): RideState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )
}

/** Development builds keep the first trip object ever seen, so its real shape can be written down. */
export const FIRST_TRIP_KEY = 'dev.firstTripJson'

export function rememberFirstTrip(raw: readonly unknown[]): void {
  if (IS_DEV === false || raw.length === 0 || kv.getString(FIRST_TRIP_KEY) !== undefined) return
  try {
    kv.set(FIRST_TRIP_KEY, JSON.stringify(raw[0]))
  } catch {
    // Not serialisable: nothing to keep.
  }
}

async function check(force = false): Promise<void> {
  // Starts and foreground switches can come close together: one answer serves them all.
  if (inFlight || getSession() === undefined || (force === false && Date.now() - lastCheck < RIDE_POLL_MS / 3)) return
  inFlight = true
  try {
    const answer = await fetchTrips(true)
    rememberFirstTrip(answer.raw)
    // The most recent open trip, when there are several.
    const open = answer.trips.filter((trip) => trip.open).reduce<Trip | undefined>((latest, trip) => (latest === undefined || (trip.startedAt ?? 0) > (latest.startedAt ?? 0) ? trip : latest), undefined)
    set({ open: open, checkedAt: Date.now() })
  } catch (error) {
    if (error instanceof SignedOutError) set({ open: undefined, checkedAt: Date.now() })
    // No connection or a server error: keep what is known and try again on the next tick.
  } finally {
    inFlight = false
  }
}

/** Asks now, whatever the timer says: right after an unlock, to see the ride start. */
export function checkRideNow(): Promise<void> {
  return check(true)
}

function start(): void {
  if (timer !== undefined) return
  void check()
  timer = setInterval(() => void check(), RIDE_POLL_MS)
}

function stop(): void {
  if (timer === undefined) return
  clearInterval(timer)
  timer = undefined
}

/** Starts or stops polling to match the session and the foreground. Call when either changes. */
export function syncRideWatch(): void {
  if (getSession() !== undefined && isActive()) start()
  else {
    stop()
    if (getSession() === undefined && state.open !== undefined) set({ open: undefined, checkedAt: 0 })
  }
}

onActiveChange(() => syncRideWatch())
