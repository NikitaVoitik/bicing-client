import { useSyncExternalStore } from 'react'
import type { TabName } from '../nav'

let active: TabName = 'Map'
const listeners = new Set<() => void>()

export function getTab(): TabName {
  return active
}

/** Switch the top-level tab from anywhere. */
export function setTab(tab: TabName): void {
  if (tab === active) return
  active = tab
  for (const listener of [...listeners]) listener()
}

export function useTab(): TabName {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getTab,
  )
}
