export type LatLon = { lat: number; lon: number }

/** Great-circle distance in metres. */
export function metresBetween(a: LatLon, b: LatLon): number {
  const p = Math.PI / 180
  const h = 0.5 - Math.cos((b.lat - a.lat) * p) / 2 + (Math.cos(a.lat * p) * Math.cos(b.lat * p) * (1 - Math.cos((b.lon - a.lon) * p))) / 2
  return 12742000 * Math.asin(Math.sqrt(h))
}
