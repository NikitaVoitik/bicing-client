/** A position fix from CoreLocation. */
export interface GeoPosition {
  latitude: number
  longitude: number
  /** Horizontal accuracy in metres. */
  accuracy: number
  /** When the fix was taken, ms since the epoch. */
  timestamp: number
}
