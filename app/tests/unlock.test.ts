import { describe, expect, test } from 'bun:test'
import { decodeUnlock, UNLOCK_SENT } from '../src/api/pbsc'
import { parseBikeCode } from '../src/lib/bikeCode'

describe('parseBikeCode', () => {
  test('the id on its own, as captured', () => {
    expect(parseBikeCode('bf49a57dd6')).toBe('bf49a57dd6')
  })
  test('hex typed in capitals, with spaces or dashes, comes out as the captured form', () => {
    expect(parseBikeCode('  BF49A57DD6 ')).toBe('bf49a57dd6')
    expect(parseBikeCode('bf49 a57d d6')).toBe('bf49a57dd6')
    expect(parseBikeCode('BF49-A57D-D6')).toBe('bf49a57dd6')
  })
  test('a code that is not hex keeps its case', () => {
    expect(parseBikeCode('Bk12XY')).toBe('Bk12XY')
  })
  test('a link carrying the id as a query value', () => {
    expect(parseBikeCode('https://example.com/unlock?bikeId=bf49a57dd6&x=1')).toBe('bf49a57dd6')
    expect(parseBikeCode('https://example.com/u?id=BF49A57DD6')).toBe('bf49a57dd6')
  })
  test('a link carrying the id as the last part of the path', () => {
    expect(parseBikeCode('https://example.com/b/bf49a57dd6')).toBe('bf49a57dd6')
    expect(parseBikeCode('https://example.com/b/bf49a57dd6/')).toBe('bf49a57dd6')
    expect(parseBikeCode('www.example.com/bike/bf49a57dd6')).toBe('bf49a57dd6')
  })
  test('nothing usable', () => {
    expect(parseBikeCode('')).toBeUndefined()
    expect(parseBikeCode('   ')).toBeUndefined()
    expect(parseBikeCode('abc')).toBeUndefined()
    expect(parseBikeCode('hello world, this is a menu')).toBeUndefined()
    expect(parseBikeCode('https://example.com/')).toBeUndefined()
    expect(parseBikeCode('WIFI:S:cafe;T:WPA;P:secret;;')).toBeUndefined()
  })
})

describe('decodeUnlock', () => {
  test('the captured answer is sent', () => {
    expect(decodeUnlock({ code: UNLOCK_SENT, message: 'Request sent to unlock using QR code.' })).toEqual({ ok: true, code: UNLOCK_SENT })
  })
  test('any other code is a refusal, with Bicing’s message', () => {
    expect(decodeUnlock({ code: 'BIKE_NOT_AVAILABLE', message: 'Bike not available' })).toEqual({ ok: false, kind: 'refused', status: 200, code: 'BIKE_NOT_AVAILABLE', message: 'Bike not available' })
  })
  test('an answer with no code is a refusal too', () => {
    const result = decodeUnlock({})
    expect(result.ok).toBe(false)
    if (result.ok === false && result.kind === 'refused') expect(result.code).toBe('NO_CODE')
  })
})
