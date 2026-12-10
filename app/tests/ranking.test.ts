// Unit tests for the pure rules behind the nearby sheet and Reserve. Run: `bun test` in app/.
import { describe, expect, test } from 'bun:test'
import type { StationInfo, StationLive } from '../src/api/public'
import { arrivalProbability, bestBetScore, bikesOf, chanceOf, forecastPercent, otherCategory, rankBestBet, rankNearest, reservePlan, walkMinutes } from '../src/data/ranking'

const ORIGIN = { lat: 41.387, lon: 2.17 }

function live(mechanical: number, electric: number, docks = 10, status = 'IN_SERVICE'): StationLive {
  return { bikes: mechanical + electric, mechanical, electric, disabledBikes: 0, docks, disabledDocks: 0, status, updatedAt: 0 }
}

/** A station `metres` north of the origin. */
function info(id: string, metres: number): StationInfo {
  return { id, name: `STATION ${id}`, address: '', lat: ORIGIN.lat + metres / 111195, lon: ORIGIN.lon, capacity: 27 }
}

function input(rows: [string, number, StationLive][]) {
  return { info: new Map(rows.map(([id, m]) => [id, info(id, m)])), live: new Map(rows.map(([id, , l]) => [id, l])), origin: ORIGIN }
}

describe('walking and counts', () => {
  test('walk minutes add a detour and never drop below 1', () => {
    expect(walkMinutes(0)).toBe(1)
    expect(walkMinutes(640)).toBe(10)
  })
  test('bikesOf counts the chosen type', () => {
    const l = live(3, 2)
    expect(bikesOf(l, 'any')).toBe(5)
    expect(bikesOf(l, 'ebike')).toBe(2)
    expect(bikesOf(l, 'mechanical')).toBe(3)
    expect(bikesOf(undefined, 'any')).toBe(0)
  })
  test('SMOU buckets', () => {
    expect(chanceOf(0.38)).toBe('low')
    expect(chanceOf(0.39)).toBe('medium')
    expect(chanceOf(0.74)).toBe('high')
    expect(chanceOf(undefined)).toBe('unknown')
  })
  test('a forecast never shows as certain', () => {
    expect(forecastPercent(1)).toBe(99)
    expect(forecastPercent(0.996)).toBe(99)
    expect(forecastPercent(0.97)).toBe(97)
    expect(forecastPercent(0)).toBe(1)
    expect(forecastPercent(Number.NaN)).toBe(50)
  })
})

describe('Nearest', () => {
  test('skips nearer stations without the type and out-of-service ones', () => {
    const answer = rankNearest(input([
      ['a', 100, live(0, 2)],
      ['b', 200, live(3, 0)],
      ['c', 50, live(4, 4, 10, 'NOT_IN_SERVICE')],
      ['d', 300, live(1, 1)],
    ]), 'bikes', 'mechanical', undefined)
    expect(answer.rows.map((r) => r.id)).toEqual(['b', 'd'])
    expect(answer.skipped).toBe(1)
  })
  test('docks mode counts free docks', () => {
    const answer = rankNearest(input([['a', 100, live(5, 0, 0)], ['b', 200, live(5, 0, 4)]]), 'docks', 'any', undefined)
    expect(answer.rows.map((r) => [r.id, r.count])).toEqual([['b', 4]])
  })
})

describe('Best bet', () => {
  test('a likely station a little further beats a near one that will be empty', () => {
    // near: 5 min away, 1 bike now, 20 % by +15. far: 6 min away, 8 bikes, 97 % by +15.
    const rows = rankBestBet(input([['near', 300, live(1, 0)], ['far', 400, live(6, 2)]]), 'any', { 15: { near: 0.2, far: 0.97 } }, 10)
    expect(rows.map((r) => r.id)).toEqual(['far', 'near'])
    expect(rows[0]?.chance).toBe('high')
    expect(rows[0]?.probability).toBeCloseTo(1 - 0.03 * (6 / 15))
    expect(rows[1]?.probability).toBeCloseTo(1 - 0.8 * (5 / 15))
  })
  test('a station a minute away with a bike now is not judged by the quarter-hour forecast', () => {
    const [row] = rankBestBet(input([['a', 60, live(3, 0)]]), 'any', { 15: { a: 0.2 } }, 10)
    expect(row?.chance).toBe('high')
  })
  test('respects the walking limit, the type and the excluded station', () => {
    const data = input([['a', 100, live(0, 3)], ['b', 300, live(2, 0)], ['c', 2000, live(5, 5)]])
    expect(rankBestBet(data, 'ebike', undefined, 10).map((r) => r.id)).toEqual(['a'])
    expect(rankBestBet(data, 'any', undefined, 10, 5, 'a').map((r) => r.id)).toEqual(['b'])
    expect(rankBestBet(data, 'any', undefined, 15).some((r) => r.id === 'c')).toBe(false)
  })
  test('no forecast counts as an even chance', () => {
    const [row] = rankBestBet(input([['a', 100, live(3, 0)]]), 'any', undefined, 10)
    expect(row?.chance).toBe('unknown')
    expect(row !== undefined && bestBetScore(row)).toBe(row !== undefined ? row.walk + 7.5 : false)
  })
})

describe('Reserve plan', () => {
  test('any prefers an e-bike, then mechanical', () => {
    expect(reservePlan(live(2, 1), 'any', true)).toEqual({ ok: true, category: 'ELECTRICAL_BIKE' })
    expect(reservePlan(live(2, 0), 'any', true)).toEqual({ ok: true, category: 'MECHANICAL_BIKE' })
    expect(reservePlan(live(2, 1), 'any', false)).toEqual({ ok: true, category: 'MECHANICAL_BIKE' })
    expect(reservePlan(live(0, 0), 'any', true)).toEqual({ ok: false, reason: 'none' })
    expect(reservePlan(live(0, 2), 'any', false)).toEqual({ ok: false, reason: 'noElectric' })
  })
  test('a chosen type is never swapped', () => {
    expect(reservePlan(live(5, 0), 'ebike', true)).toEqual({ ok: false, reason: 'none' })
    expect(reservePlan(live(0, 5), 'mechanical', true)).toEqual({ ok: false, reason: 'none' })
    expect(reservePlan(live(0, 5), 'ebike', false)).toEqual({ ok: false, reason: 'noElectric' })
  })
  test('the other type after a refusal', () => {
    expect(otherCategory(live(2, 1), 'ELECTRICAL_BIKE', true)).toBe('MECHANICAL_BIKE')
    expect(otherCategory(live(0, 1), 'ELECTRICAL_BIKE', true)).toBeUndefined()
    expect(otherCategory(live(2, 1), 'MECHANICAL_BIKE', false)).toBeUndefined()
  })
})

describe('arrivalProbability', () => {
  const slots = { 15: 0.4, 30: 0.2, 60: 0.1 } as const
  const slot = (offset: 15 | 30 | 60): number | undefined => slots[offset]

  test('a short walk to a station with a bike now stays close to certain', () => {
    expect(arrivalProbability(1, 3, slot)).toBeCloseTo(1 - 0.6 / 15)
    expect(arrivalProbability(1, 3, slot)).toBeGreaterThan(0.95)
  })
  test('lands on each forecast at its own minute', () => {
    expect(arrivalProbability(15, 3, slot)).toBeCloseTo(0.4)
    expect(arrivalProbability(30, 3, slot)).toBeCloseTo(0.2)
    expect(arrivalProbability(60, 3, slot)).toBeCloseTo(0.1)
  })
  test('interpolates between forecasts and holds the last one beyond an hour', () => {
    expect(arrivalProbability(20, 3, slot)).toBeCloseTo(0.4 - 0.2 / 3)
    expect(arrivalProbability(45, 3, slot)).toBeCloseTo(0.15)
    expect(arrivalProbability(90, 3, slot)).toBeCloseTo(0.1)
  })
  test('starts from zero when the station has none of the type now', () => {
    expect(arrivalProbability(5, 0, slot)).toBeCloseTo(0.4 / 3)
  })
  test('is unknown when a slot it needs is missing', () => {
    expect(arrivalProbability(5, 3, () => undefined)).toBeUndefined()
    expect(arrivalProbability(20, 3, (offset) => (offset === 15 ? 0.5 : undefined))).toBeUndefined()
    expect(arrivalProbability(5, 3, (offset) => (offset === 15 ? 0.5 : undefined))).toBeCloseTo(1 - 0.5 / 3)
  })
})
