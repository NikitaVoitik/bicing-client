import { useCallback, useLayoutEffect, useRef } from 'react'
import type { SharedViewProps } from 'nitro-ui-renderer'
import type { NativeScanner } from '../specs/NativeScanner.nitro'
import { ScannerHost } from './ScannerHost'

/** Where the camera stands: `denied` means no camera access, `unavailable` no usable camera. */
export type ScannerState = 'starting' | 'running' | 'stopped' | 'denied' | 'unavailable'

/** Props for {@link Scanner}. */
export interface ScannerProps extends Omit<SharedViewProps, 'children'> {
  /** Runs the camera while `true`. */
  active: boolean
  torch?: boolean
  /** Each QR code read, as text. The same text is not repeated within 2 seconds. */
  onCode: (text: string) => void
  onState?: (state: ScannerState) => void
}

function asState(value: string): ScannerState {
  return value === 'running' || value === 'stopped' || value === 'denied' || value === 'unavailable' ? value : 'starting'
}

/** The back camera, reading QR codes. iOS only. Needs a size from `layout`. */
export function Scanner(props: ScannerProps) {
  const { onCode, onState, ...hostProps } = props
  const latest = useRef(props)

  useLayoutEffect(() => {
    latest.current = props
  })

  const attach = useCallback((view: NativeScanner | null) => {
    if (view === null) return
    view.setOnCode((text) => latest.current.onCode(text))
    view.setOnState((state) => latest.current.onState?.(asState(state)))
    return () => {
      view.setOnCode(undefined)
      view.setOnState(undefined)
    }
  }, [])

  return <ScannerHost {...hostProps} ref={attach} />
}
