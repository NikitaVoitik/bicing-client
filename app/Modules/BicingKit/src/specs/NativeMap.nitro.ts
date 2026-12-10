import { iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'
import type { MapRegion } from './MapRegion'

export * from '#nitro/NativeMap'

/**
 * A MapKit map with station rings. The station set is sent once (`setStations`), then only the counts that changed
 * (`updateCounts`). Each ring (arcs, number, level) is worked out natively from its counts, `mode`, `bikeType` and
 * `palette`, so a mode or bike-type switch is one native pass with nothing sent per station.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeMap' } })
export declare class NativeMap extends View {
  public constructor()
  /** `'bikes'` or `'docks'`: which count the pins show. */
  mode: string
  /**
   * In bikes mode, which bikes the number in the ring counts: `'any'`, `'ebike'` or `'mechanical'`. The arcs always
   * show both kinds.
   */
  bikeType: string
  /**
   * Ring colours, `#RRGGBB` each, comma separated:
   * `plenty,few,none,outline,ebike,track,ink,disc` (5 or more, 1 to 4, none, out of service; the e-bike arc; the empty
   * track; the number; the ring's centre). The first four alone are accepted, with built-in defaults for the rest.
   */
  palette: string
  /** Pins of this id are drawn larger, on top, and never grouped. Empty for none. */
  selectedId: string
  /** The owner's favourite station ids, comma separated: their rings win a collision with other stations. */
  favouriteIds: string
  /** Shows the blue user-location dot (needs location permission). */
  showsUserLocation: boolean
  /** `'dark'`, `'light'` or `''` (follow the system). */
  colorScheme: string
  /**
   * Every station, one per line: `id,lat,lon`. Replaces the set: stations kept by id keep their counts, new ones show
   * no count until `updateCounts` names them, missing ones are removed.
   */
  setStations(stations: string): void
  /**
   * Counts that changed, one station per line: `id,bikes,electric,docks,inService` (`inService` is 1 or 0). Unknown ids
   * are ignored. Only the pins on screen are redrawn.
   */
  updateCounts(counts: string): void
  /** Called with the pin id when a pin is tapped. A tap on a group of pins zooms in instead. */
  setOnSelect(callback: ((id: string) => void) | undefined): void
  /** Called when the user finished moving the map. Leave unset when nothing listens: no call into JavaScript then. */
  setOnRegionChange(callback: ((region: MapRegion) => void) | undefined): void
  /** Moves the map. */
  setRegion(region: MapRegion, animated: boolean): void
}
