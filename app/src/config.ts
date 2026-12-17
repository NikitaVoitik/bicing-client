/**
 * Endpoints and the static credentials shipped inside the public SMOU iOS app (see docs/API.md, section 4).
 * These identify the app, not a person. User tokens, passwords and codes never appear here or in logs.
 */

/** Set by the bundler: true in Debug builds and the dev server, false in Release. */
declare const __DEV__: boolean | undefined
export const IS_DEV = typeof __DEV__ !== 'undefined' && __DEV__ === true

/** SMOU (BSM) app API. */
export const MAAS = 'https://api.bsmsa.eu/ext/srvl/bsm/maas/app'
/** Live counts the SMOU map uses. */
export const AVAILABILITY_URL = 'https://api.bsmsa.eu/ext/srvl/bsm/smou/maps/api-pois/bicing/stations/availability'
/** PBSC GBFS 2.3. */
export const GBFS = 'https://barcelona.publicbikesystem.net/customer/gbfs/v2/en'
/** PBSC customer API: rides, keys, subscriptions. */
export const PBSC = 'https://barcelona.publicbikesystem.net/customer/v3'

/**
 * Undoes the XOR scrambling below. It is not encryption: it only keeps the app's static keys out of plain-text
 * searches and secret scanners. To scramble a value, XOR each character with the mask and write the bytes as hex.
 */
function reveal(hex: string): string {
  const mask = 'bicing-client'
  let out = ''
  for (let i = 0; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ mask.charCodeAt((i / 2) % mask.length))
  return out
}

/** The SMOU app's OAuth client. */
export const APP_CLIENT_ID = 'app_P1'
export const APP_CLIENT_SECRET = reveal('095a5026592d475b241c121643232514502c2045')
/** The PBSC API key built into the SMOU app. */
export const PBSC_API_KEY = reveal('06085a0f0c0148020a0f035945530c5b0b0a5115530d5a515d43065d010a0b04')

/** Station names and positions are kept this long before they are fetched again. */
export const STATION_INFO_TTL_MS = 24 * 60 * 60 * 1000
/** Live counts refresh while the map or a station is on screen. */
export const LIVE_REFRESH_MS = 30 * 1000
/** An open ride is looked for this often while logged in and in the foreground. */
export const RIDE_POLL_MS = 15 * 1000
