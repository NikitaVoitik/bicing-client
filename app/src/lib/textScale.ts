import { useSyncExternalStore } from 'react'
import { Device } from 'app-bicingkit'
import { kv } from './storage'

/** 'system' follows the phone's text-size setting; the others are fixed steps chosen in Settings. */
export type TextSizePref = 'system' | 'default' | 'large' | 'larger'

/** Layouts are built to hold up to this: a 15 pt label still fits a 44 pt control. */
const MAX_SCALE = 1.35
const MIN_SCALE = 0.9
const STEPS: Record<Exclude<TextSizePref, 'system'>, number> = { default: 1, large: 1.15, larger: 1.3 }

const listeners = new Set<() => void>()
let pref: TextSizePref = readPref()
let scale = resolve()

function readPref(): TextSizePref {
  const stored = kv.getString('textSize')
  return stored === 'default' || stored === 'large' || stored === 'larger' ? stored : 'system'
}

function systemScale(): number {
  try {
    const value = Device.fontScale()
    return Number.isFinite(value) && value > 0 ? value : 1
  } catch {
    // A native build from before `fontScale` existed.
    return 1
  }
}

function resolve(): number {
  const raw = pref === 'system' ? systemScale() : STEPS[pref]
  // Two decimals: stable font sizes, and no re-render for a change nobody could see.
  return Math.round(Math.min(MAX_SCALE, Math.max(MIN_SCALE, raw)) * 100) / 100
}

function update(): void {
  const next = resolve()
  if (next === scale) return
  scale = next
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getTextSizePref(): TextSizePref {
  return pref
}

export function setTextSizePref(next: TextSizePref): void {
  pref = next
  kv.set('textSize', next)
  for (const listener of [...listeners]) listener()
  update()
}

/** Re-reads the phone's setting. Call when the app may have been away (a tab or Settings coming into view). */
export function refreshTextScale(): void {
  if (pref === 'system') update()
}

export function getTextScale(): number {
  return scale
}

export function useTextSizePref(): TextSizePref {
  return useSyncExternalStore(subscribe, getTextSizePref)
}

/** Multiplier for every font size in the app. Heights that hold text use `minHeight` or multiply by this. */
export function useTextScale(): number {
  return useSyncExternalStore(subscribe, getTextScale)
}
