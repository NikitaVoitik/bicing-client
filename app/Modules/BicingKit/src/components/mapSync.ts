import type { MapCounts, MapStation } from './MapView'

/** The two native calls the diff needs (NativeMap has them). */
export type MapSink = { setStations(stations: string): void; updateCounts(counts: string): void }

export type Sent = { stations: ReadonlyMap<string, MapStation> | undefined; counts: Map<string, MapCounts> }

function sameCounts(a: MapCounts, b: MapCounts): boolean {
  return a.bikes === b.bikes && a.electric === b.electric && a.docks === b.docks && (a.status === 'IN_SERVICE') === (b.status === 'IN_SERVICE')
}

/** Sends what changed since the last call: the station set when it is a new object, then the counts that differ. */
export function syncMap(view: MapSink, stations: ReadonlyMap<string, MapStation>, counts: ReadonlyMap<string, MapCounts>, sent: Sent): void {
  if (sent.stations !== stations) {
    let text = ''
    for (const station of stations.values()) text += `${station.id},${station.lat},${station.lon}\n`
    view.setStations(text)
    sent.stations = stations
    // New stations have no counts yet: send them all once.
    sent.counts = new Map()
  }
  let diff = ''
  for (const [id, next] of counts) {
    if (stations.has(id) === false) continue
    const previous = sent.counts.get(id)
    if (previous !== undefined && (previous === next || sameCounts(previous, next))) continue
    diff += `${id},${next.bikes},${next.electric},${next.docks},${next.status === 'IN_SERVICE' ? 1 : 0}\n`
    sent.counts.set(id, next)
  }
  if (diff !== '') view.updateCounts(diff)
}

