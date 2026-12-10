import { useSyncExternalStore } from 'react'
import { fetchBicingInfo, type BicingInfo } from '../api/account'
import { fetchKeys, fetchProfile, fetchSubscriptions, fetchTrips, type BicingKey, type PbscProfile, type Subscription, type Trip } from '../api/pbsc'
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
  /** What PBSC lets the owner do: reserve, rent e-bikes. */
  profile?: PbscProfile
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

/** What is on screen is this fresh or fresher: coming back to the tab within it sends nothing. */
const FRESH_MS = 60 * 1000

// Read from storage when an account screen first asks, not at launch: the map's first frame does not need them.
let account: AccountData | undefined
let rides: RidesData | undefined

function readCaches(): void {
  account = { ...cachedFor<Omit<AccountData, 'loading' | 'error'>>(ACCOUNT_KEY), loading: false }
  const cachedRides = cachedFor<{ trips: Trip[]; fetchedAt: number }>(RIDES_KEY)
  rides = { trips: cachedRides?.trips, fetchedAt: cachedRides?.fetchedAt, loading: false }
}

function getAccount(): AccountData {
  if (account === undefined) readCaches()
  return account as AccountData
}

function getRides(): RidesData {
  if (rides === undefined) readCaches()
  return rides as RidesData
}
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAccount(): AccountData {
  return useSyncExternalStore(subscribe, getAccount)
}

export function useRides(): RidesData {
  return useSyncExternalStore(subscribe, getRides)
}

/**
 * Settles each part on its own: a failing PBSC call still shows the SMOU plan, and the other way round. The four calls
 * run in parallel. Skipped when the last answer is under a minute old, unless `force`.
 */
export async function refreshAccount(force = false): Promise<void> {
  const session = getSession()
  const before = getAccount()
  if (session === undefined || before.loading) return
  if (force === false && before.error === undefined && before.fetchedAt !== undefined && Date.now() - before.fetchedAt < FRESH_MS) return
  account = { ...before, loading: true }
  emit()
  const [info, keys, subscriptions, profile] = await Promise.allSettled([session.userId !== '' ? fetchBicingInfo(session.userId) : Promise.reject(new Error('No user id in the session')), fetchKeys(), fetchSubscriptions(), fetchProfile()])
  if (getSession() === undefined) return
  const failures = [info, keys, subscriptions, profile].filter((result): result is PromiseRejectedResult => result.status === 'rejected')
  const next = {
    info: info.status === 'fulfilled' ? info.value : before.info,
    keys: keys.status === 'fulfilled' ? keys.value : before.keys,
    subscriptions: subscriptions.status === 'fulfilled' ? subscriptions.value : before.subscriptions,
    profile: profile.status === 'fulfilled' ? profile.value : before.profile,
    fetchedAt: failures.length < 4 ? Date.now() : before.fetchedAt,
  }
  const signedOut = failures.some((failure) => failure.reason instanceof SignedOutError)
  account = { ...next, loading: false, error: signedOut ? undefined : failures.length > 0 ? errorLine(failures[0]?.reason) : undefined }
  writeJson(kv, ACCOUNT_KEY, { userId: session.userId, value: next } satisfies Cached<typeof next>)
  emit()
}

/** This month's rides. Skipped when the last answer is under a minute old, unless `force`. */
export async function refreshRides(force = false): Promise<void> {
  const session = getSession()
  const before = getRides()
  if (session === undefined || before.loading) return
  if (force === false && before.error === undefined && before.fetchedAt !== undefined && Date.now() - before.fetchedAt < FRESH_MS) return
  rides = { ...before, loading: true }
  emit()
  try {
    const answer = await fetchTrips(false)
    rememberFirstTrip(answer.raw)
    const trips = [...answer.trips].sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
    const fetchedAt = Date.now()
    rides = { trips: trips, fetchedAt: fetchedAt, loading: false }
    writeJson(kv, RIDES_KEY, { userId: session.userId, value: { trips: trips, fetchedAt: fetchedAt } })
  } catch (error) {
    rides = { ...before, loading: false, error: error instanceof SignedOutError ? undefined : errorLine(error) }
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

/** Loads the cache of the account that just logged in, and fetches the account at once, before its tab is shown. */
export function loadAccountCache(): void {
  readCaches()
  emit()
  void refreshAccount(true)
}
