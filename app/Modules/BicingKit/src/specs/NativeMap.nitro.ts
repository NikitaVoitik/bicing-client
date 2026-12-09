import { iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'
import type { MapRegion } from './MapRegion'

export * from '#nitro/NativeMap'

/** A MapKit map with station pins. */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeMap' } })
export declare class NativeMap extends View {
  public constructor()
  /**
   * `JSON.stringify(MapPin[])`: `{ id, lat, lon, label, color, dim }`. Pins are matched by id between updates:
   * changed ones are redrawn in place, new ones added, missing ones removed. Invalid JSON changes nothing.
   */
  pins: string
  /** Pins of this id are drawn larger, on top. Empty for none. */
  selectedId: string
  /** Shows the blue user-location dot (needs location permission). */
  showsUserLocation: boolean
  /** `'dark'`, `'light'` or `''` (follow the system). */
  colorScheme: string
  /** Called with the pin id when a pin is tapped. A tap on a group of pins zooms in instead. */
  setOnSelect(callback: ((id: string) => void) | undefined): void
  /** Called when the user finished moving the map. */
  setOnRegionChange(callback: ((region: MapRegion) => void) | undefined): void
  /** Moves the map. */
  setRegion(region: MapRegion, animated: boolean): void
}
