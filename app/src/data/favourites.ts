import { useSyncExternalStore } from 'react'
import { kv, readJson, writeJson } from '../lib/storage'

const KEY = 'favourites'
let ids: readonly string[] = readJson<string[]>(kv, KEY) ?? []
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function save(next: readonly string[]): void {
  ids = next
  writeJson(kv, KEY, next)
  for (const listener of [...listeners]) listener()
}

export function getFavourites(): readonly string[] {
  return ids
}

/** Saved station ids, in the order they were added. */
export function useFavourites(): readonly string[] {
  return useSyncExternalStore(subscribe, getFavourites)
}

export function toggleFavourite(id: string): boolean {
  const on = ids.includes(id)
  save(on ? ids.filter((item) => item !== id) : [...ids, id])
  return on === false
}

export function restoreFavourites(previous: readonly string[]): void {
  save(previous)
}
