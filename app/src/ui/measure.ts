import { useEffect, useRef, useState, type RefObject } from 'react'
import type { ViewRef } from 'nitro-ui-renderer'

export type Measured = { width: number; height: number }

const NONE: Measured = { width: 0, height: 0 }

/**
 * The laid-out size of a view. Nitro views have no layout callback, so the frame is read after every render, once
 * layout has run, and again a frame later (text measured late); state changes only when the size does.
 * A list that scrolls under something docked reserves this height, never a constant.
 */
export function useMeasured(): [RefObject<ViewRef | null>, Measured] {
  const ref = useRef<ViewRef>(null)
  const [size, setSize] = useState<Measured>(NONE)
  useEffect(() => {
    let cancelled = false
    const read = (): void => {
      if (cancelled) return
      const view = ref.current
      if (view === null) return
      const frame = view.getFrame()
      const width = Math.round(frame.width * 2) / 2
      const height = Math.round(frame.height * 2) / 2
      setSize((previous) => (previous.width === width && previous.height === height ? previous : { width, height }))
    }
    const first = requestAnimationFrame(() => {
      read()
      second = requestAnimationFrame(read)
    })
    let second: number | undefined
    return () => {
      cancelled = true
      cancelAnimationFrame(first)
      if (second !== undefined) cancelAnimationFrame(second)
    }
  })
  return [ref, size]
}

/**
 * How far to lift a form so `target` ends `gap` above the top of `dock` while `active` (a field near the end of the
 * form has the keyboard). NitroUI's ScrollView cannot scroll to a view, so the caller lifts its content with a
 * negative top margin instead, which the scroll view clips like a scroll. Read once the keyboard has settled; back
 * to 0 when the field lets go or the keyboard goes down.
 */
export function useLiftAbove(target: RefObject<ViewRef | null>, dock: RefObject<ViewRef | null>, active: boolean, keyboard: number, gap = 12): number {
  const [lift, setLift] = useState(0)
  useEffect(() => {
    if (active === false || keyboard === 0) {
      setLift(0)
      return
    }
    let frame: number | undefined
    const timer = setTimeout(() => {
      frame = requestAnimationFrame(() => {
        const box = target.current?.getFrameInWindow()
        const bar = dock.current?.getFrameInWindow()
        if (box === undefined || bar === undefined || bar.height === 0) return
        const over = Math.round(box.y + box.height + gap - bar.y)
        setLift((previous) => Math.max(0, previous + over))
      })
    }, 80)
    return () => {
      clearTimeout(timer)
      if (frame !== undefined) cancelAnimationFrame(frame)
    }
  }, [active, keyboard, target, dock, gap])
  return lift
}
