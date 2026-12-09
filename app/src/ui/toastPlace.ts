// Where a toast sits: its bottom edge, in points above the bottom of the screen host it is drawn in.
// Kept free of native imports so the arithmetic is tested headless (scripts/tests/chat-scroll-toast.test.ts).

/** Space between the toast and whatever is docked under it. */
export const TOAST_GAP = 12

export type ToastPlace = {
  /** `useKeyboardInset()`: what the keyboard covers above the bottom safe area (0 when it is down). */
  keyboard: number
  /** `useSafeAreaInsets().bottom`. */
  insetBottom: number
  /** Chrome the keyboard covers (the tab bar): counted only while the keyboard is down. */
  tabOffset?: number
  /** Chrome that rides above the keyboard or the bottom inset (a strip, a number pad), when it is not measured. */
  dockOffset?: number
  /**
   * The measured height of a dock that sits at the very bottom of the host, its bottom padding (inset, keyboard, tab
   * bar) included: a composer that grows, a footer. When known it wins, so the toast always clears the dock's real top.
   */
  dockHeight?: number
}

/** The toast's `bottom`. It is never below the top of anything docked, with the keyboard up or down. */
export function toastBottom({ keyboard, insetBottom, tabOffset = 0, dockOffset = 0, dockHeight }: ToastPlace): number {
  if (dockHeight !== undefined && dockHeight > 0) return dockHeight + TOAST_GAP
  // The keyboard inset is measured above the safe area, so the two add up (as in Screen and Footer).
  if (keyboard > 0) return insetBottom + keyboard + dockOffset + TOAST_GAP
  // A docked bar holds the bottom inset itself, at least 16 on a phone without a home indicator; on a tab root it sits
  // on the tab bar.
  if (dockOffset > 0) return Math.max(insetBottom, 16) + tabOffset + dockOffset + TOAST_GAP
  return insetBottom + tabOffset + TOAST_GAP
}
