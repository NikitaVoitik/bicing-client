import { iOS, type HybridObject } from 'nitro-core'
import type { GeoPosition } from './GeoPosition'
import type { LocationPermission } from './LocationPermission'

export * from '#nitro/Location'

/** CoreLocation: when-in-use permission and one-shot position. */
@iOS({ language: 'swift', implementation: { className: 'HybridLocation' } })
export declare class Location extends HybridObject {
  static getPermission(): LocationPermission
  /** Shows the system prompt when undetermined; otherwise resolves with the current state. */
  static requestPermission(): Promise<LocationPermission>
  /** One position fix (the last known one when fresh, within 60 s). Rejects without permission or after 15 s. */
  static currentPosition(): Promise<GeoPosition>
}
