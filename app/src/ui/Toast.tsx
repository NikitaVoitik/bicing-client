import { useSyncExternalStore } from 'react'
import { View, useSafeAreaInsets } from 'nitro-ui-renderer'
import { useKeyboard } from './keyboard'
import { Device } from 'app-bicingkit'
import { gutter, useTheme } from '../theme'
import { Pressable } from './Pressable'
import { toastBottom } from './toastPlace'
import { Txt } from './Txt'

type ToastState = { id: number; message: string; actionLabel?: string; onAction?: () => void; tone: 'default' | 'good' | 'bad' }

let current: ToastState | undefined
let nextId = 1
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

function dismiss(): void {
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
  current = undefined
  emit()
}

/** One toast at a time, 3 s: a short confirmation at the bottom of the screen, optionally with an action such as Undo. */
export function toast(message: string, options: { actionLabel?: string; onAction?: () => void; tone?: ToastState['tone']; durationMs?: number } = {}): void {
  if (timer !== undefined) clearTimeout(timer)
  current = { id: nextId, message: message, actionLabel: options.actionLabel, onAction: options.onAction, tone: options.tone ?? 'default' }
  nextId += 1
  if (options.tone === 'bad') Device.hapticImpact(2)
  timer = setTimeout(dismiss, options.durationMs ?? (options.onAction !== undefined ? 4000 : 3000))
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Mount once per screen host. Renders nothing until a toast is shown.
 * `tabOffset` is chrome the keyboard covers (the tab bar): it is dropped while the keyboard is open.
 * `dockOffset` is chrome that rides above the keyboard or the bottom inset (a strip, the number pad).
 * `dockHeight` is the measured height of a dock at the bottom of the host (a composer, a footer), its bottom padding
 * included: when given it wins, so a composer that grows to five lines still has the toast above it.
 * The toast is a 48 pt pill in the accent, 12 above whatever is docked and 20 from the sides; in a workout it is
 * cream with ink text. Only a toast with an action takes taps; a plain one lets them through to what is under it.
 */
export function ToastHost({ tabOffset = 0, dockOffset = 0, dockHeight }: { tabOffset?: number; dockOffset?: number; dockHeight?: number }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const state = useSyncExternalStore(subscribe, () => current)
  if (state === undefined) return null
  const fill = theme.text
  const text = theme.bg
  const bottom = toastBottom({ keyboard: keyboard, insetBottom: insets.bottom, tabOffset: tabOffset, dockOffset: dockOffset, dockHeight: dockHeight })
  const tappable = state.actionLabel !== undefined
  // The pill is the positioned view itself: no wrapper around it to catch taps meant for the field or Send.
  return (
    <View
      key={state.id}
      layout={{ position: 'absolute', left: gutter, right: gutter, bottom: bottom, minHeight: 48, paddingLeft: 18, paddingRight: tappable ? 6 : 18, flexDirection: 'row', alignItems: 'center', gap: 8 }}
      style={{ background: fill, cornerRadius: 24, cornerCurve: 'continuous' }}
      isUserInteractionEnabled={tappable}
    >
      <Txt size={15} weight="semibold" color={text} layout={{ flex: 1, marginVertical: 10 }}>
        {state.message}
      </Txt>
      {state.actionLabel !== undefined ? (
        <Pressable
          onPress={() => {
            const action = state.onAction
            dismiss()
            action?.()
          }}
          layout={{ height: 44, paddingHorizontal: 12, justifyContent: 'center' }}
        >
          <View>
            <Txt size={15} weight="semibold" color={text} lines={1}>
              {state.actionLabel}
            </Txt>
            {/* The action is underlined: Nitro's Text has no decoration, so the line is drawn. */}
            <View layout={{ height: 1.5, marginTop: 1 }} style={{ background: text }} />
          </View>
        </Pressable>
      ) : null}
    </View>
  )
}
