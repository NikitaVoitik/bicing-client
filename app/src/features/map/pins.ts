import type { MapPin } from 'app-bicingkit'
import { countFor, isInService, type MapMode, type StationInfo, type StationLive } from '../../data/stations'
import type { Theme } from '../../theme'

/** The colour of a count: none, a few, plenty. Out of service is grey. */
export function countColor(theme: Theme, count: number, inService: boolean): string {
  if (inService === false) return theme.outline
  if (count === 0) return theme.bad
  if (count <= 2) return theme.warn
  return theme.good
}

export function buildPins(info: ReadonlyMap<string, StationInfo>, live: ReadonlyMap<string, StationLive>, mode: MapMode, ebikesOnly: boolean, theme: Theme): MapPin[] {
  const pins: MapPin[] = []
  for (const station of info.values()) {
    const counts = live.get(station.id)
    const inService = isInService(counts)
    const count = countFor(counts, mode, ebikesOnly)
    pins.push({ id: station.id, lat: station.lat, lon: station.lon, label: counts === undefined ? '–' : inService ? String(count) : '×', color: countColor(theme, count, inService), dim: inService === false })
  }
  return pins
}
