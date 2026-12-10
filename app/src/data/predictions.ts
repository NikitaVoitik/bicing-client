import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { fetchProbabilities } from '../api/public'
import { isoMinute } from '../lib/format'
import { kv, readJson, writeJson } from '../lib/storage'
import type { ArrivalPredictions } from './ranking'
import { isActive, onActiveChange } from './foreground'
import { stationsSettled } from './stations'

/** The offsets the station sheet shows, in minutes. */
export const PREDICTION_OFFSETS = [15, 30, 60] as const

export type Likelihood = 'low' | 'medium' | 'high'

/** The SMOU app's buckets (appInit config): low under 39 %, medium under 74 %, high from there. */
export function likelihood(probability: number): Likelihood {
  if (probability < 0.39) return 'low'
  if (probability < 0.74) return 'medium'
  return 'high'
}

/** `now + offset` rounded up to five minutes, so sheets opened within the same five minutes share an answer. */
export function predictionTime(now: number, offsetMinutes: number): number {
  const step = 5 * 60 * 1000
  return Math.ceil((now + offsetMinutes * 60 * 1000) / step) * step
}

/**
 * One answer covers every station, so answers are kept per target time (ms), shared by every sheet and saved, so a
 * sheet opened soon after a relaunch draws at once. Targets in the past are dropped.
 */
type Answers = Record<string, Record<string, number>>

const KEY = 'predictions'
let answers: Answers | undefined
const pending = new Map<number, Promise<void>>()
const listeners = new Set<() => void>()
let version = 0

/** Read on first use, not at launch: the map does not need it for its first frame. */
function load(): Answers {
  if (answers === undefined) {
    answers = readJson<Answers>(kv, KEY) ?? {}
    prune()
  }
  return answers
}

function prune(): void {
  if (answers === undefined) return
  const now = Date.now()
  for (const target of Object.keys(answers)) if (Number(target) < now) delete answers[target]
}

function emit(): void {
  version += 1
  for (const listener of [...listeners]) listener()
}

function targets(now: number): number[] {
  return PREDICTION_OFFSETS.map((offset) => predictionTime(now, offset))
}

/** Fetches the answers for `now`'s targets that are not kept yet, in parallel. Failures are not kept. */
export function loadPredictions(now: number = Date.now()): Promise<void> {
  const kept = load()
  const jobs = targets(now).map((target) => {
    if (kept[String(target)] !== undefined) return Promise.resolve()
    let job = pending.get(target)
    if (job === undefined) {
      job = fetchProbabilities(isoMinute(target))
        .then((values) => {
          prune()
          kept[String(target)] = values
          writeJson(kv, KEY, kept)
          emit()
        })
        .finally(() => pending.delete(target))
      pending.set(target, job)
    }
    return job
  })
  return Promise.all(jobs).then(() => undefined)
}

/**
 * Fetches the next predictions in the background once the live counts are in, so a station sheet rarely waits. Called
 * after the map's first render and when the app comes back to the foreground.
 */
export function prefetchPredictions(): void {
  void stationsSettled()
    .then(() => (isActive() ? loadPredictions() : undefined))
    .catch(() => undefined)
}

onActiveChange((active) => {
  if (active && answers !== undefined) prefetchPredictions()
})

export type StationPrediction = { offset: number; at: number; probability: number | undefined }

/** The bike probabilities for one station at +15, +30 and +60 min, from what is kept; `undefined` while none is. */
export function useStationPredictions(stationId: string, now: number): { rows: StationPrediction[] | undefined; error: boolean } {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => version,
  )
  const times = targets(now)
  const key = times.join(',')
  const [error, setError] = useState(false)
  useEffect(() => {
    let cancelled = false
    setError(false)
    loadPredictions(now).catch(() => {
      if (cancelled === false) setError(true)
    })
    return () => {
      cancelled = true
    }
    // The rounded times only change every five minutes, so this does not re-run on each tick.
  }, [key])
  const kept = load()
  const found = times.map((at) => kept[String(at)])
  if (found.some((answer) => answer === undefined)) return { rows: undefined, error: error }
  return { rows: times.map((at, index) => ({ offset: PREDICTION_OFFSETS[index] ?? 0, at: at, probability: found[index]?.[stationId] })), error: false }
}

/**
 * Every station's bike probability at +15, +30 and +60 min from `now`, by offset, from what is kept (an offset not
 * loaded yet is missing). Asks for the missing ones; the answer object is stable while nothing new arrives.
 */
export function useArrivalPredictions(now: number, active: boolean): ArrivalPredictions | undefined {
  const seen = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => version,
  )
  const times = targets(now)
  const key = times.join(',')
  useEffect(() => {
    if (active) loadPredictions(now).catch(() => undefined)
    // The rounded times only change every five minutes.
  }, [key, active])
  return useMemo(() => {
    const kept = load()
    const out: ArrivalPredictions = {}
    let any = false
    times.forEach((at, index) => {
      const answer = kept[String(at)]
      const offset = PREDICTION_OFFSETS[index]
      if (answer !== undefined && offset !== undefined) {
        out[offset] = answer
        any = true
      }
    })
    return any ? out : undefined
  }, [key, seen])
}
