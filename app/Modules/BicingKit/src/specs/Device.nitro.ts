import { iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Device'

/** Device-level services: Keychain, model identifier, text size, haptics. */
@iOS({ language: 'swift', implementation: { className: 'HybridDevice' } })
export declare class Device extends HybridObject {
  /**
   * Reads `key` from the Keychain (this device only, readable after first unlock, never in backups).
   * Returns `''` when the key is absent or cannot be read.
   */
  static secureGet(key: string): string
  /** Stores `value` under `key`, replacing it. `false` when the Keychain refused it. */
  static secureSet(key: string, value: string): boolean
  /** Removes `key`; nothing happens when it is absent. */
  static secureRemove(key: string): void
  /** The hardware model identifier, e.g. `iPhone14,5`. */
  static modelIdentifier(): string
  /** The system text-size setting as a multiplier: 1 is the default size. */
  static fontScale(): number
  /** A light selection tick. */
  static hapticSelection(): void
  /** Whether the app is in the foreground and active. */
  static isActive(): boolean
  /** Replaces the callback told when the app becomes active (`true`) or leaves the foreground (`false`). */
  static setOnActiveChange(callback: ((active: boolean) => void) | undefined): void
  /** An impact haptic. `strength`: 0 light, 1 medium, 2 heavy. */
  static hapticImpact(strength: number): void
}
