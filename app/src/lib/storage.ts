import { MMKV } from 'nitro-mmkv'

/** Small settings and flags. */
export const kv = new MMKV({ id: 'bicing.kv' })

const stores = new Map<string, MMKV>()

/** One MMKV file per collection so keys can be listed cheaply. */
export function openStore(name: string): MMKV {
  let store = stores.get(name)
  if (store === undefined) {
    store = new MMKV({ id: `bicing.${name}` })
    stores.set(name, store)
  }
  return store
}

/** A key only `scrubRemoved` writes, for a moment. */
const SCRUB_KEY = '__scrub'
/** At least this many zero bytes: more than a fresh store's whole file (one page, 4 KB on Android, 16 KB on iOS). */
const SCRUB_MIN_BYTES = 64 * 1024

/**
 * Overwrites the bytes of values removed from `store`, so a removed secret is really gone from its file (G-006).
 *
 * MMKV is an append-only log: `remove` appends a tombstone and leaves the old record in the file, and neither `trim()`
 * (a no-op while the file is one page) nor `clearAll()` zeroes anything. A full rewrite only happens when a write does
 * not fit, and it moves the live records to the start of the file and appends the new value right after them. So:
 * `trim()` bounds the file to about twice its data; a zero value bigger than the whole file then forces that rewrite
 * and lies over every byte the old records used; removing it and trimming again shrinks the file back. Returns false
 * when the store cannot do this (the test stub).
 */
export function scrubRemoved(store: MMKV): boolean {
  try {
    const used = store.byteSize
    if (typeof used !== 'number' || typeof store.trim !== 'function') return false
    store.trim()
    store.set(SCRUB_KEY, new ArrayBuffer(Math.max(SCRUB_MIN_BYTES, 2 * (used + 4) + 4096)))
    store.remove(SCRUB_KEY)
    store.trim()
    return true
  } catch {
    return false
  }
}

export function readJson<T>(store: MMKV, key: string): T | undefined {
  const raw = store.getString(key)
  if (raw === undefined) return undefined
  try {
    return JSON.parse(raw) as T
  } catch {
    return undefined
  }
}

export function writeJson(store: MMKV, key: string, value: unknown): void {
  store.set(key, JSON.stringify(value))
}
