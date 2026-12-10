/**
 * The bike id the unlock call takes, from what a bike's QR code says or what the owner typed.
 *
 * One QR code has been seen so far, and only as the id it produced (`bf49a57dd6`: 10 lowercase hex characters); what
 * the QR text itself looks like is not known. So this accepts the id on its own, or a link carrying it as a query value
 * or as the last part of the path. Hex ids are lowercased, as the captured one was; spaces and dashes typed between
 * groups are dropped.
 */

const TOKEN = /^[A-Za-z0-9]{4,32}$/
const HEX = /^[0-9a-fA-F]+$/
/** Query keys that might carry the id, most likely first. */
const KEYS = ['bikeId', 'bike_id', 'bike', 'id', 'code', 'qr', 'b', 'c']

function clean(token: string): string | undefined {
  const compact = token.replace(/[\s-]+/g, '')
  if (TOKEN.test(compact) === false) return undefined
  return HEX.test(compact) ? compact.toLowerCase() : compact
}

/** The query values and path parts of a link, without relying on URL (not on every engine). */
function linkParts(text: string): { query: Map<string, string>; path: string[] } | undefined {
  const match = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(text) ?? /^www\.[^/?#]*([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(text)
  if (match === null) return undefined
  const query = new Map<string, string>()
  for (const pair of (match[2] ?? '').slice(1).split('&')) {
    if (pair === '') continue
    const at = pair.indexOf('=')
    const key = at < 0 ? pair : pair.slice(0, at)
    const value = at < 0 ? '' : pair.slice(at + 1)
    try {
      query.set(decodeURIComponent(key), decodeURIComponent(value.replace(/\+/g, ' ')))
    } catch {
      query.set(key, value)
    }
  }
  const path = (match[1] ?? '').split('/').filter((part) => part !== '')
  return { query: query, path: path }
}

/** The bike id in `text`, or `undefined` when there is none. */
export function parseBikeCode(text: string): string | undefined {
  const trimmed = text.trim()
  if (trimmed === '') return undefined
  const link = linkParts(trimmed)
  if (link === undefined) return clean(trimmed)
  for (const key of KEYS) {
    const value = link.query.get(key)
    if (value !== undefined) {
      const id = clean(value)
      if (id !== undefined) return id
    }
  }
  for (let index = link.path.length - 1; index >= 0; index -= 1) {
    const id = clean(link.path[index] ?? '')
    if (id !== undefined) return id
  }
  return undefined
}
