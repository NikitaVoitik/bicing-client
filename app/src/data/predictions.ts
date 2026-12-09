import { useEffect, useState } from 'react'
import { fetchProbabilities } from '../api/public'
import { isoMinute } from '../lib/format'

/** The offsets the station sheet shows, in minutes. */
export const PREDICTION_OFFSETS = [15, 30, 60] as const

export type Likelihood = 'low' | 'medium' | 'high'

/** The SMOU app's buckets (appInit config): low under 39 %, medium under 74 %, high from there. */
export function likelihood(probability: number): Likelihood {
  if (probability < 0.39) return 'low'
  if (probability < 0.74) return 'medium'
  return 'high'
}

// One answer covers every station, so it is kept per timestamp and shared by every sheet.
const cache = new Map<string, Promise<Record<string, number>>>()

function forTimestamp(timestamp: string): Promise<Record<string, number>> {
  let pending = cache.get(timestamp)
  if (pending === undefined) {
    pending = fetchProbabilities(timestamp)
    // A failure is not kept: the next sheet asks again.
    pending.catch(() => cache.delete(timestamp))
    cache.set(timestamp, pending)
    // Only recent timestamps are reused; drop the oldest beyond a few.
    while (cache.size > 12) {
      const oldest = cache.keys().next().value
      if (oldest === undefined) break
      cache.delete(oldest)
    }
  }
  return pending
}

/** `now + offset` rounded up to five minutes, so sheets opened within the same five minutes share an answer. */
export function predictionTime(now: number, offsetMinutes: number): number {
  const step = 5 * 60 * 1000
  return Math.ceil((now + offsetMinutes * 60 * 1000) / step) * step
}

export type StationPrediction = { offset: number; at: number; probability: number | undefined }

/** The bike probabilities for one station at +15, +30 and +60 min. `undefined` while loading; `error` on failure. */
export function useStationPredictions(stationId: string, now: number): { rows: StationPrediction[] | undefined; error: boolean } {
  const [rows, setRows] = useState<StationPrediction[] | undefined>(undefined)
  const [error, setError] = useState(false)
  // The rounded times only change every five minutes, so the effect does not re-run on each tick.
  const key = PREDICTION_OFFSETS.map((offset) => predictionTime(now, offset)).join(',')
  useEffect(() => {
    let cancelled = false
    const times = key.split(',').map(Number)
    Promise.all(times.map((at) => forTimestamp(isoMinute(at))))
      .then((answers) => {
        if (cancelled) return
        setError(false)
        setRows(answers.map((answer, index) => ({ offset: PREDICTION_OFFSETS[index] ?? 0, at: times[index] ?? 0, probability: answer[stationId] })))
      })
      .catch(() => {
        if (cancelled === false) setError(true)
      })
    return () => {
      cancelled = true
    }
  }, [stationId, key])
  return { rows: rows, error: error }
}
