import { iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'
import type { MapRegion } from './MapRegion'

export * from '#nitro/NativeMap'

/**
 * A MapKit map with station pins. The station set is sent once (`setStations`), then only the counts that changed
 * (`updateCounts`). Each pin's label and colour are worked out natively from its counts, `mode`, `ebikesOnly` and
 * `palette`, so a mode or filter switch is one native pass with nothing sent per station.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeMap' } })
export declare class NativeMap extends View {
  public constructor()
  /** `'bikes'` or `'docks'`: which count the pins show. */
  mode: string
  /** In bikes mode, count electric bikes only. */
  ebikesOnly: boolean
  /** Pin colours, `#RRGGBB` each, comma separated: `good,warn,bad,outline` (3 or more, 1 or 2, none, out of service). */
  palette: string
  /** Pins of this id are drawn larger, on top. Empty for none. */
  selectedId: string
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
