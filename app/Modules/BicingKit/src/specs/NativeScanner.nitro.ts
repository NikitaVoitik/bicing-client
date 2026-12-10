import { iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/NativeScanner'

/**
 * The back camera, reading QR codes. Asks for camera access the first time it runs. Give it a size from layout.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeScanner' } })
export declare class NativeScanner extends View {
  public constructor()
  /** Runs the camera while `true`; stops it (and the torch) when `false` or when the view leaves the screen. */
  active: boolean
  /** The torch, while the camera runs. */
  torch: boolean
  /** Called with the text of each QR code read. The same text is not repeated within 2 seconds. */
  setOnCode(callback: ((text: string) => void) | undefined): void
  /** Called with `'starting'`, `'running'`, `'stopped'`, `'denied'` (no camera access) or `'unavailable'` (no camera). */
  setOnState(callback: ((state: string) => void) | undefined): void
}
