import type { StationInfo, StationLive } from '../api/public'
import type { VehicleCategory } from '../api/pbsc'
import { metresBetween, type LatLon } from '../lib/geo'

/**
 * Pure rules for the nearby sheet and Reserve: walking time, the count of the owner's bike type, Best bet and Nearest
 * rankings, and which category to reserve. No storage or native imports, so `bun test` runs them as they are.
 */

export type BikeType = 'any' | 'ebike' | 'mechanical'

/** Walking speed on the street: 80 m a minute (4.8 km/h). */
export const WALK_M_PER_MIN = 80
/** Streets are not straight lines: the Eixample grid adds about a quarter to the crow-flies distance. */
export const DETOUR = 1.25

/** Minutes on foot for a straight-line distance, at least 1. */
export function walkMinutes(metres: number): number {
  return Math.max(1, Math.round((metres * DETOUR) / WALK_M_PER_MIN))
}

/** How many bikes of `type` a station has; `any` counts both. */
export function bikesOf(live: StationLive | undefined, type: BikeType): number {
  if (live === undefined) return 0
  if (type === 'ebike') return live.electric
  if (type === 'mechanical') return live.mechanical
  return live.bikes
}

export function inService(live: StationLive | undefined): live is StationLive {
  return live !== undefined && live.status === 'IN_SERVICE'
}

/** Forecast slots kept, in minutes ahead. */
export type ArrivalSlot = 15 | 30 | 60

/**
 * The chance a bike is still there after a `walk`-minute walk, interpolated in a straight line between known points:
 * the live count now (certain when it has a bike of the type) and the +15 / +30 / +60 forecasts. Reading the +15
 * forecast as is for a 1-minute walk would describe a quarter of an hour from now, not the arrival. `undefined` when
 * a slot the walk falls between is not kept yet.
 */
export function arrivalProbability(walk: number, bikesNow: number, slot: (offset: ArrivalSlot) => number | undefined): number | undefined {
  const points: Array<[number, number | undefined]> = [
    [0, bikesNow > 0 ? 1 : 0],
    [15, slot(15)],
    [30, slot(30)],
    [60, slot(60)],
  ]
  const minutes = Math.max(0, walk)
  for (let index = 1; index < points.length; index += 1) {
    const [toMinute, to] = points[index] as [number, number | undefined]
    if (minutes > toMinute && index < points.length - 1) continue
    const [fromMinute, from] = points[index - 1] as [number, number | undefined]
    if (to === undefined || from === undefined) return undefined
    const t = Math.min(1, (minutes - fromMinute) / (toMinute - fromMinute))
    return from + (to - from) * t
  }
  return undefined
}

export type Chance = 'high' | 'medium' | 'low' | 'unknown'

/** The SMOU buckets: low under 39 %, medium under 74 %, high from there. */
export function chanceOf(probability: number | undefined): Chance {
  if (probability === undefined) return 'unknown'
  if (probability < 0.39) return 'low'
  if (probability < 0.74) return 'medium'
  return 'high'
}

/**
 * A forecast as a whole percent for display, kept within 1–99: the service's model saturates (about half the stations
 * come back as exactly 1.0 or 0.0), but a forecast is never certain, so 100 % or 0 % would overclaim.
 */
export function forecastPercent(probability: number): number {
  if (Number.isFinite(probability) === false) return 50
  return Math.min(99, Math.max(1, Math.round(probability * 100)))
}

/** The arrival verdict in words, with a mark that carries it without colour. */
export function verdict(chance: Chance): { mark: string; text: string } {
  if (chance === 'high') return { mark: '✓', text: 'Very likely still there when you arrive' }
  if (chance === 'medium') return { mark: '~', text: 'Might be taken before you arrive' }
  if (chance === 'low') return { mark: '!', text: 'Probably gone before you arrive' }
  return { mark: '?', text: 'No forecast for when you arrive' }
}

/** One station in a ranked list. */
export type Ranked = {
  id: string
  info: StationInfo
  live: StationLive
  metres: number
  walk: number
  /** The count the list shows: bikes of the owner's type, or free docks. */
  count: number
  /** The chance of a bike when the owner gets there (bikes lists only, when a forecast is kept). */
  probability?: number
  chance: Chance
}

/** Kept predictions by offset (15, 30, 60), each by station id. A missing offset is not loaded yet. */
export type ArrivalPredictions = Partial<Record<15 | 30 | 60, Readonly<Record<string, number>>>>

export type RankInput = {
  info: ReadonlyMap<string, StationInfo>
  live: ReadonlyMap<string, StationLive>
  origin: LatLon
}

function candidates(input: RankInput, count: (live: StationLive) => number): Ranked[] {
  const out: Ranked[] = []
  for (const [id, live] of input.live) {
    if (inService(live) === false) continue
    const info = input.info.get(id)
    if (info === undefined) continue
    const metres = metresBetween(input.origin, info)
    out.push({ id: id, info: info, live: live, metres: metres, walk: walkMinutes(metres), count: count(live), chance: 'unknown' })
  }
  return out
}

function withChance(row: Ranked, predictions: ArrivalPredictions | undefined): Ranked {
  const probability = arrivalProbability(row.walk, row.count, (offset) => predictions?.[offset]?.[row.id])
  return { ...row, probability: probability, chance: chanceOf(probability) }
}

export type NearestAnswer = { rows: Ranked[]; /** Nearer stations skipped because they have none. */ skipped: number }

/** The nearest stations that have at least one bike of `type` (or a free dock), nearest first. */
export function rankNearest(input: RankInput, mode: 'bikes' | 'docks', type: BikeType, predictions: ArrivalPredictions | undefined, limit = 8): NearestAnswer {
  const all = candidates(input, (live) => (mode === 'docks' ? live.docks : bikesOf(live, type))).sort((a, b) => a.metres - b.metres)
  const rows: Ranked[] = []
  let skipped = 0
  for (const row of all) {
    if (rows.length >= limit) break
    if (row.count === 0) {
      skipped += 1
      continue
    }
    rows.push(mode === 'bikes' ? withChance(row, predictions) : row)
  }
  return { rows: rows, skipped: skipped }
}

/**
 * Lower is better: minutes on foot, plus up to 15 for a poor chance that a bike is still there on arrival, plus 5 when
 * only one bike of the type is left. A station without a forecast counts as an even chance.
 */
export function bestBetScore(row: Ranked): number {
  return row.walk + (1 - (row.probability ?? 0.5)) * 15 + (row.count <= 1 ? 5 : 0)
}

/** Stations within `walkLimit` minutes that have a bike of `type`, best bet first. */
export function rankBestBet(input: RankInput, type: BikeType, predictions: ArrivalPredictions | undefined, walkLimit: number, limit = 5, exclude?: string): Ranked[] {
  return candidates(input, (live) => bikesOf(live, type))
    .filter((row) => row.count > 0 && row.walk <= walkLimit && row.id !== exclude)
    .map((row) => withChance(row, predictions))
    .sort((a, b) => bestBetScore(a) - bestBetScore(b) || a.metres - b.metres)
    .slice(0, limit)
}

/** What Reserve asks for at a station, or why it cannot. */
export type ReservePlan = { ok: true; category: VehicleCategory } | { ok: false; reason: 'none' | 'noElectric' }

/**
 * The category to reserve for the owner's type: `any` takes an e-bike when there is one (and e-bikes are allowed),
 * else a mechanical one.
 */
export function reservePlan(live: StationLive | undefined, type: BikeType, canRentElectrical: boolean): ReservePlan {
  const electric = live?.electric ?? 0
  const mechanical = live?.mechanical ?? 0
  if (type === 'ebike') {
    if (canRentElectrical === false) return { ok: false, reason: 'noElectric' }
    return electric > 0 ? { ok: true, category: 'ELECTRICAL_BIKE' } : { ok: false, reason: 'none' }
  }
  if (type === 'mechanical') return mechanical > 0 ? { ok: true, category: 'MECHANICAL_BIKE' } : { ok: false, reason: 'none' }
  if (electric > 0 && canRentElectrical) return { ok: true, category: 'ELECTRICAL_BIKE' }
  if (mechanical > 0) return { ok: true, category: 'MECHANICAL_BIKE' }
  return { ok: false, reason: electric > 0 ? 'noElectric' : 'none' }
}

/** The other category, when the station has one of it (for "try the other type" after a refusal). */
export function otherCategory(live: StationLive | undefined, tried: VehicleCategory, canRentElectrical: boolean): VehicleCategory | undefined {
  if (tried === 'ELECTRICAL_BIKE') return (live?.mechanical ?? 0) > 0 ? 'MECHANICAL_BIKE' : undefined
  return (live?.electric ?? 0) > 0 && canRentElectrical ? 'ELECTRICAL_BIKE' : undefined
}

export function categoryWord(category: VehicleCategory): string {
  return category === 'ELECTRICAL_BIKE' ? 'e-bike' : 'mechanical bike'
}

/** The bike type a category belongs to, for ranking the next station after a refusal. */
export function typeOfCategory(category: VehicleCategory): BikeType {
  return category === 'ELECTRICAL_BIKE' ? 'ebike' : 'mechanical'
}
