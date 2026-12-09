import { useEffect, useState } from 'react'
import { useKeyboardInset } from 'nitro-ui-renderer'

/** After the inset last changed (it changes every frame while the keyboard moves), when to read it again. */
export const KEYBOARD_RECHECK_MS: readonly number[] = [250, 700]

/**
 * `useKeyboardInset()`, read again once the keyboard has settled while it reads as up.
 *
 * NitroUI's snapshot is the live native value, read when the component renders, and the last change notice can come
 * before the keyboard's own layout has finished. A component that renders on nothing else then keeps a keyboard that
 * has gone. On iPhone (9 Dec) the tab bar stayed hidden under Coach with the keyboard down, mid-reply, while the dock
 * above it (re-rendered by the stream) had already read 0 and kept the bar's space: an empty band under the composer.
 * Two late renders read the value again; while the keyboard is down nothing is scheduled.
 */
export function useKeyboard(): number {
  const keyboard = useKeyboardInset()
  const [, setCheck] = useState(0)
  useEffect(() => {
    if (keyboard <= 0) return
    const timers = KEYBOARD_RECHECK_MS.map((ms) => setTimeout(() => setCheck((count) => count + 1), ms))
    return () => {
      for (const timer of timers) clearTimeout(timer)
    }
  }, [keyboard])
  return keyboard
}
