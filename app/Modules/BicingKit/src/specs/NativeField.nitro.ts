import { iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/NativeField'

/** A one-line UITextField: secure entry, keyboard types, AutoFill content types. Give it a height from layout. */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeField' } })
export declare class NativeField extends View {
  public constructor()
  placeholder: string
  /** Masks the text (passwords). */
  secure: boolean
  /** `'default'`, `'email'`, `'number'` or `'code'` (letters and digits, no capitals or corrections). */
  keyboard: string
  /** AutoFill hint: `'username'`, `'password'`, `'oneTimeCode'` or `''`. */
  contentType: string
  /** `'next'`, `'go'`, `'done'` or `'default'`. */
  returnKey: string
  /** `#RRGGBB`. */
  textColor: string
  placeholderColor: string
  fontSize: number
  /** Called for edits made by the user. */
  setOnChangeText(callback: ((text: string) => void) | undefined): void
  /** Called when the return key is pressed. */
  setOnSubmit(callback: (() => void) | undefined): void
  setText(text: string): void
  focus(): void
  blur(): void
}
