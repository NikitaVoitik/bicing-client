import { expect, test } from 'bun:test'
import { APP_CLIENT_SECRET, PBSC_API_KEY } from '../src/config'

test('the scrambled app keys decode to the shapes SMOU and PBSC expect', () => {
  expect(APP_CLIENT_SECRET).toMatch(/^[A-Za-z0-9]{20}$/)
  expect(PBSC_API_KEY).toMatch(/^[0-9a-f]{32}$/)
})
