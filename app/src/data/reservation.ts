import { useSyncExternalStore } from 'react'
import { reserveBike, type Reservation, type ReserveFailure, type VehicleCategory } from '../api/pbsc'
import { getSession } from '../api/session'
import { kv, readJson, writeJson } from '../lib/storage'

/**
 * The owner's reservation. Bicing has no way to read a reservation back or cancel it, so the answer to the reserve
 * call is all there is: it is kept in MMKV and survives a relaunch, and the countdown runs on this phone. Only one is
 * held at a time; a second is refused here before anything is sent.
 */

export type ReservationState = {
  /** The bike being held, until it runs out (or a ride starts). */
  active: Reservation | undefined
  /** A reserve call is under way. */
  pending: { stationId: string; category: VehicleCategory } | undefined
  /** The last attempt failed: what was asked and what came back. Cleared by the next attempt or `dismissFailure`. */
  failure: { stationId: string; category: VehicleCategory; error: ReserveFailure; at: number } | undefined
  /** The strike count from the last answer that carried one, and when. */
  strikes: { count: number; at: number } | undefined
  /** The owner has seen the "can't be cancelled" note at least once. */
  noteSeen: boolean
}

const ACTIVE_KEY = 'reservation.active'
const STRIKES_KEY = 'reservation.strikes'
const NOTE_KEY = 'reservation.noteSeen'

type Kept = Reservation & { userId: string }

function readActive(): Reservation | undefined {
  const kept = readJson<Kept>(kv, ACTIVE_KEY)
  if (kept === undefined || typeof kept.expiresAt !== 'number' || kept.expiresAt <= Date.now()) return undefined
  // A reservation belongs to the account that made it.
  const session = getSession()
  if (session !== undefined && kept.userId !== '' && kept.userId !== session.userId) return undefined
  return kept
}

let state: ReservationState = {
  active: readActive(),
  pending: undefined,
  failure: undefined,
  strikes: readJson<{ count: number; at: number }>(kv, STRIKES_KEY),
  noteSeen: kv.getBoolean(NOTE_KEY) === true,
}
const listeners = new Set<() => void>()
let expiryTimer: ReturnType<typeof setTimeout> | undefined

function set(next: Partial<ReservationState>): void {
  state = { ...state, ...next }
  for (const listener of [...listeners]) listener()
}

function keepActive(active: Reservation | undefined): void {
  if (expiryTimer !== undefined) clearTimeout(expiryTimer)
  expiryTimer = undefined
  if (active === undefined) kv.remove(ACTIVE_KEY)
  else {
    writeJson(kv, ACTIVE_KEY, { ...active, userId: getSession()?.userId ?? '' } satisfies Kept)
    // One timer for the end, not a tick: the banner runs its own clock while it is on screen.
    expiryTimer = setTimeout(() => expire(active.id), Math.max(0, active.expiresAt - Date.now()) + 250)
  }
}

function expire(id: string): void {
  if (state.active?.id !== id) return
  keepActive(undefined)
  set({ active: undefined })
}

if (state.active !== undefined) keepActive(state.active)

function noteStrikes(count: number | undefined): Partial<ReservationState> {
  if (count === undefined) return {}
  const strikes = { count: count, at: Date.now() }
  writeJson(kv, STRIKES_KEY, strikes)
  return { strikes: strikes }
}

export function getReservation(): ReservationState {
  return state
}

export function useReservation(): ReservationState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )
}

/** Whether a reservation is held right now (its time not yet up). */
export function hasActiveReservation(now: number = Date.now()): boolean {
  return state.active !== undefined && state.active.expiresAt > now
}

export function markNoteSeen(): void {
  if (state.noteSeen) return
  kv.set(NOTE_KEY, true)
  set({ noteSeen: true })
}

export function dismissFailure(): void {
  if (state.failure !== undefined) set({ failure: undefined })
}

/**
 * Asks Bicing to hold a bike. Refused without a call while another reservation is held or one is being made. The
 * outcome lands in the state (`active` or `failure`) and is returned.
 */
export async function reserve(stationId: string, category: VehicleCategory): Promise<{ ok: boolean }> {
  if (state.pending !== undefined || hasActiveReservation()) return { ok: false }
  set({ pending: { stationId: stationId, category: category }, failure: undefined })
  const result = await reserveBike(stationId, category)
  if (result.ok) {
    keepActive(result.reservation)
    set({ pending: undefined, active: result.reservation, ...noteStrikes(result.reservation.strikes) })
    return { ok: true }
  }
  set({ pending: undefined, failure: { stationId: stationId, category: category, error: result, at: Date.now() }, ...noteStrikes(result.kind === 'aborted' ? result.strikes : undefined) })
  return { ok: false }
}

/** A ride started: the held bike was taken, so the reservation is over. */
export function reservationUsed(): void {
  if (state.active === undefined) return
  keepActive(undefined)
  set({ active: undefined })
}

/** On logout: the reservation and strikes belong to the account. */
export function clearReservation(): void {
  keepActive(undefined)
  kv.remove(STRIKES_KEY)
  set({ active: undefined, failure: undefined, strikes: undefined })
}
