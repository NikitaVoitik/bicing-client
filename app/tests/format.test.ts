// Unit tests for the name tidying shared by the feeds and the screens. Run: `bun test` in app/.
import { describe, expect, test } from 'bun:test'
import { counted, plural, stationName, tidyName } from '../src/lib/format'

describe('tidyName', () => {
  test('trims, collapses spaces and drops the space before a comma', () => {
    expect(tidyName(' Gran Via de les Corts Catalanes , 652')).toBe('Gran Via de les Corts Catalanes, 652')
    expect(tidyName('PL.  CATALUNYA ,\t7 ')).toBe('PL. CATALUNYA, 7')
  })

  test('leaves a tidy name alone', () => {
    expect(tidyName('Pl. Catalunya, 10-11 (la Rambla)')).toBe('Pl. Catalunya, 10-11 (la Rambla)')
    expect(tidyName('')).toBe('')
  })
})

describe('stationName', () => {
  test('tidies before title-casing, so cached raw names show tidy', () => {
    expect(stationName(' GRAN VIA DE LES CORTS CATALANES , 652')).toBe('Gran Via de les Corts Catalanes, 652')
  })
})

describe('plural', () => {
  test('the singular for exactly one, the plural for zero and many', () => {
    expect(plural(1, 'e-bike')).toBe('e-bike')
    expect(plural(0, 'e-bike')).toBe('e-bikes')
    expect(plural(2, 'mechanical bike')).toBe('mechanical bikes')
    expect(plural(-1, 'dock')).toBe('docks')
  })

  test('takes an irregular plural', () => {
    expect(plural(1, 'station has', 'stations have')).toBe('station has')
    expect(plural(3, 'station has', 'stations have')).toBe('stations have')
  })
})

describe('counted', () => {
  test('puts the count before the agreeing noun', () => {
    expect(counted(1, 'free dock')).toBe('1 free dock')
    expect(counted(0, 'free dock')).toBe('0 free docks')
    expect(counted(1, 'strike')).toBe('1 strike')
    expect(counted(27, 'dock')).toBe('27 docks')
    expect(counted(1, 'bike')).toBe('1 bike')
  })
})
