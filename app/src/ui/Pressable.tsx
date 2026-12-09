import { useMemo, useRef, type ReactNode } from 'react'
import { LongPressGestureRecognizer, GestureRecognizerState, TapGestureRecognizer, View, type ViewProps, type ViewRef } from 'nitro-ui-renderer'
import { Device } from 'app-bicingkit'

export type PressableProps = {
  children?: ReactNode
  onPress?: () => void
  onLongPress?: () => void
  disabled?: boolean
  /** Fade the view to 40 % while disabled. Defaults to true; pass false when the caller draws its own disabled state (as `Button` does with the theme's disabled tokens). */
  dimDisabled?: boolean
  /** Haptic tick on press. Defaults to a light selection tick. */
  haptic?: 'none' | 'selection' | 'light' | 'medium'
  /** Scale the view briefly when pressed. Defaults to true. */
  feedback?: boolean
  layout?: ViewProps['layout']
  style?: ViewProps['style']
}

function tick(kind: PressableProps['haptic']): void {
  if (kind === 'none') return
  if (kind === 'light' || kind === 'medium') Device.hapticImpact(kind === 'light' ? 0 : 1)
  else Device.hapticSelection()
}

/**
 * A tappable container. The tap fires immediately; the visual response is a short native spring,
 * so it never delays the action or blocks scrolling.
 */
export function Pressable({ children, onPress, onLongPress, disabled = false, dimDisabled = true, haptic = 'selection', feedback = true, layout, style }: PressableProps) {
  const ref = useRef<ViewRef>(null)
  const latest = useRef({ onPress, onLongPress, haptic, feedback })
  latest.current = { onPress, onLongPress, haptic, feedback }
  const hasLongPress = onLongPress !== undefined

  const recognizers = useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = () => {
      const current = latest.current
      const view = ref.current
      if (view !== null && current.feedback) {
        view.setScale(0.96, 0.96, 1)
        view.animateSpring(0.3, 0.7, () => view.setScale(1, 1, 1)).startAnimation()
      }
      tick(current.haptic)
      current.onPress?.()
    }
    if (hasLongPress === false) return [tap]
    const hold = new LongPressGestureRecognizer()
    hold.minimumPressDuration = 0.35
    hold.onLongPress = (recognizer) => {
      if (recognizer.state !== GestureRecognizerState.Began) return
      Device.hapticImpact(1)
      latest.current.onLongPress?.()
    }
    return [tap, hold]
  }, [hasLongPress])

  return (
    <View ref={ref} layout={layout} style={disabled && dimDisabled ? { ...style, opacity: 0.4 } : style} gestureRecognizers={disabled ? undefined : recognizers}>
      {children}
    </View>
  )
}
