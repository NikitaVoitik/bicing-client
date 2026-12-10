// Unit tests for the name tidying shared by the feeds and the screens. Run: `bun test` in app/.
import { describe, expect, test } from 'bun:test'
import { stationName, tidyName } from '../src/lib/format'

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
