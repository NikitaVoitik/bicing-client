import { useSyncExternalStore } from 'react'
import { fetchBicingInfo, type BicingInfo } from '../api/account'
import { fetchKeys, fetchSubscriptions, fetchTrips, type BicingKey, type Subscription, type Trip } from '../api/pbsc'
import { getSession, SignedOutError } from '../api/session'
import { errorLine } from '../lib/http'
import { kv, readJson, writeJson } from '../lib/storage'
import { rememberFirstTrip } from './ride'

/**
 * What the account screens show, kept from the last answer so they render at once (local first) and refreshed when
 * they come on screen. Kept per account; forgotten on logout.
 */
export type AccountData = {
  info?: BicingInfo
  keys?: BicingKey[]
  subscriptions?: Subscription[]
  fetchedAt?: number
  error?: string
  loading: boolean
}

export type RidesData = { trips?: Trip[]; fetchedAt?: number; error?: string; loading: boolean }

const ACCOUNT_KEY = 'account.cache'
const RIDES_KEY = 'rides.cache'

type Cached<T> = { userId: string; value: T }

function cachedFor<T>(key: string): T | undefined {
  const session = getSession()
  const cached = readJson<Cached<T>>(kv, key)
  if (session === undefined || cached === undefined || cached.userId !== session.userId) return undefined
  return cached.value
}

let account: AccountData = { ...cachedFor<Omit<AccountData, 'loading' | 'error'>>(ACCOUNT_KEY), loading: false }
let rides: RidesData = { trips: cachedFor<{ trips: Trip[]; fetchedAt: number }>(RIDES_KEY)?.trips, loading: false }
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAccount(): AccountData {
  return useSyncExternalStore(subscribe, () => account)
}

export function useRides(): RidesData {
  return useSyncExternalStore(subscribe, () => rides)
}

/** Settles each part on its own: a failing PBSC call still shows the SMOU plan, and the other way round. */
export async function refreshAccount(): Promise<void> {
  const session = getSession()
  if (session === undefined || account.loading) return
  account = { ...account, loading: true }
  emit()
  const [info, keys, subscriptions] = await Promise.allSettled([session.userId !== '' ? fetchBicingInfo(session.userId) : Promise.reject(new Error('No user id in the session')), fetchKeys(), fetchSubscriptions()])
  if (getSession() === undefined) return
  const failures = [info, keys, subscriptions].filter((result): result is PromiseRejectedResult => result.status === 'rejected')
  const next = {
    info: info.status === 'fulfilled' ? info.value : account.info,
    keys: keys.status === 'fulfilled' ? keys.value : account.keys,
    subscriptions: subscriptions.status === 'fulfilled' ? subscriptions.value : account.subscriptions,
    fetchedAt: failures.length < 3 ? Date.now() : account.fetchedAt,
  }
  const signedOut = failures.some((failure) => failure.reason instanceof SignedOutError)
  account = { ...next, loading: false, error: signedOut ? undefined : failures.length > 0 ? errorLine(failures[0]?.reason) : undefined }
  writeJson(kv, ACCOUNT_KEY, { userId: session.userId, value: next } satisfies Cached<typeof next>)
  emit()
}

export async function refreshRides(): Promise<void> {
  const session = getSession()
  if (session === undefined || rides.loading) return
  rides = { ...rides, loading: true }
  emit()
  try {
    const answer = await fetchTrips(false)
    rememberFirstTrip(answer.raw)
    const trips = [...answer.trips].sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
    rides = { trips: trips, fetchedAt: Date.now(), loading: false }
    writeJson(kv, RIDES_KEY, { userId: session.userId, value: { trips: trips, fetchedAt: Date.now() } })
  } catch (error) {
    rides = { ...rides, loading: false, error: error instanceof SignedOutError ? undefined : errorLine(error) }
  }
  emit()
}

/** Forgets everything kept for the account (on logout or when the session ends). */
export function clearAccountData(): void {
  kv.remove(ACCOUNT_KEY)
  kv.remove(RIDES_KEY)
  account = { loading: false }
  rides = { loading: false }
  emit()
}

/** Loads the cache of the account that just logged in. */
export function loadAccountCache(): void {
  account = { ...cachedFor<Omit<AccountData, 'loading' | 'error'>>(ACCOUNT_KEY), loading: false }
  rides = { trips: cachedFor<{ trips: Trip[]; fetchedAt: number }>(RIDES_KEY)?.trips, loading: false }
  emit()
}
