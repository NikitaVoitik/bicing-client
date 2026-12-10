/** Formatters without Intl (Hermes has none). */

function pad(value: number): string {
  return value < 10 ? `0${value}` : `${value}`
}

/** `14:05` in local time. */
export function clock(ms: number): string {
  const date = new Date(ms)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** `9 Dec`, or `9 Dec 2025` outside the current year. */
export function day(ms: number, now: number): string {
  const date = new Date(ms)
  const sameYear = date.getFullYear() === new Date(now).getFullYear()
  return `${date.getDate()} ${MONTHS[date.getMonth()] ?? ''}${sameYear ? '' : ` ${date.getFullYear()}`}`
}

/** `just now`, `4 min ago`, `2 h ago`, else the day and time. */
export function ago(ms: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - ms) / 1000))
  if (seconds < 45) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 12) return `${hours} h ago`
  return `${day(ms, now)}, ${clock(ms)}`
}

/** A running time: `4:07`, `1:04:07`. */
export function elapsed(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = total % 60
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`
}

/** A duration in words: `12 min`, `1 h 05`. */
export function duration(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60))
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${pad(minutes % 60)}`
}

/** `350 m`, `1.2 km`. */
export function distance(metres: number): string {
  if (metres < 950) return `${Math.max(10, Math.round(metres / 10) * 10)} m`
  return `${(Math.round(metres / 100) / 10).toFixed(1)} km`
}

/** ISO-8601 UTC to the minute, the only timestamp form the prediction API accepts: `2026-12-09T20:00:00Z`. */
export function isoMinute(ms: number): string {
  const date = new Date(ms)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:00Z`
}

/**
 * A name or address as the feeds send it, tidied: no spaces at the ends, one space between words, none before a comma.
 * Some come as ` Gran Via de les Corts Catalanes , 6…`.
 */
export function tidyName(raw: string): string {
  return raw.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim()
}

/** A station name as GBFS writes it (`GRAN VIA CORTS CATALANES, 760`) in title case. */
export function stationName(raw: string): string {
  const small = new Set(['de', 'del', 'la', 'les', 'el', 'els', 'i', 'y', "d'", "l'"])
  // Tidied here as well as where the feed is read: names cached before that was done are shown tidy too.
  return tidyName(raw)
    .toLowerCase()
    .split(' ')
    .map((word, index) => {
      if (word.length === 0) return word
      if (index > 0 && small.has(word)) return word
      // l'Hospitalet, d'Aragó: capitalise after the apostrophe.
      const apostrophe = word.match(/^([dl]')(.+)$/)
      if (apostrophe !== null) return `${apostrophe[1]}${(apostrophe[2] ?? '').charAt(0).toUpperCase()}${(apostrophe[2] ?? '').slice(1)}`
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(' ')
}

/** `one` for a count of 1, else `many` (default: `one` + `s`): `plural(1, 'e-bike')` is `e-bike`. */
export function plural(count: number, one: string, many = `${one}s`): string {
  return count === 1 ? one : many
}

/** A count and its noun: `1 free dock`, `3 free docks`, `0 strikes`. */
export function counted(count: number, one: string, many = `${one}s`): string {
  return `${count} ${plural(count, one, many)}`
}
