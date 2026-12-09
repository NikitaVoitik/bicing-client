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

/** The SMOU app's OAuth client. */
export const APP_CLIENT_ID = 'app_P1'
export const APP_CLIENT_SECRET = '<APP_CLIENT_SECRET>'
/** The PBSC API key built into the SMOU app. */
export const PBSC_API_KEY = '<PBSC_API_KEY>'

/** Station names and positions are kept this long before they are fetched again. */
export const STATION_INFO_TTL_MS = 24 * 60 * 60 * 1000
/** Live counts refresh while the map or a station is on screen. */
export const LIVE_REFRESH_MS = 30 * 1000
/** An open ride is looked for this often while logged in and in the foreground. */
export const RIDE_POLL_MS = 15 * 1000
