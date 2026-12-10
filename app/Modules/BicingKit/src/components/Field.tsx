import { useCallback, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import type { SharedViewProps } from 'nitro-ui-renderer'
import type { NativeField } from '../specs/NativeField.nitro'
import { FieldHost } from './FieldHost'

/** Imperative handle of a {@link Field}. */
export interface FieldRef {
  setText(text: string): void
  focus(): void
  blur(): void
}

/** Props for {@link Field}. */
export interface FieldProps extends Omit<SharedViewProps, 'children'> {
  /** Text when the field mounts. */
  defaultValue?: string
  placeholder?: string
  secure?: boolean
  keyboard?: 'default' | 'email' | 'number' | 'code'
  contentType?: 'username' | 'password' | 'oneTimeCode'
  returnKey?: 'default' | 'next' | 'go' | 'done'
  textColor?: string
  placeholderColor?: string
  fontSize?: number
  onChangeText?: (text: string) => void
  onSubmit?: () => void
  ref?: Ref<FieldRef>
}

/** A one-line native text field. iOS only. Needs a height from `layout`. */
export function Field(props: FieldProps) {
  const { onChangeText, onSubmit, ref, defaultValue, ...hostProps } = props
  const field = useRef<NativeField | null>(null)
  const latest = useRef(props)

  useLayoutEffect(() => {
    latest.current = props
  })

  const attach = useCallback((view: NativeField | null) => {
    field.current = view
    if (view === null) return
    if (latest.current.defaultValue !== undefined) view.setText(latest.current.defaultValue)
    view.setOnChangeText((text) => latest.current.onChangeText?.(text))
    view.setOnSubmit(() => latest.current.onSubmit?.())
    return () => {
      view.setOnChangeText(undefined)
      view.setOnSubmit(undefined)
      field.current = null
    }
  }, [])

  useImperativeHandle(ref, () => ({
    setText: (text) => field.current?.setText(text),
    focus: () => field.current?.focus(),
    blur: () => field.current?.blur(),
  }), [])

  return <FieldHost {...hostProps} ref={attach} />
}
