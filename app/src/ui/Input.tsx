import type { Ref } from 'react'
import { View, type ViewProps } from 'nitro-ui-renderer'
import { Field, type FieldProps, type FieldRef } from 'app-bicingkit'
import { useTextScale } from '../lib/textScale'
import { radius, useTheme } from '../theme'
import { Txt } from './Txt'

type Layout = NonNullable<ViewProps['layout']>

export type InputProps = Pick<FieldProps, 'defaultValue' | 'placeholder' | 'secure' | 'keyboard' | 'contentType' | 'returnKey' | 'onChangeText' | 'onSubmit'> & {
  inputRef?: Ref<FieldRef>
  /** Label above the field: 13.5 / 600 `text2`, 6 below. */
  label?: string
  /** A 1.5 pt `bad` ring and this line under the field in `badText`. */
  error?: string
  layout?: Layout
}

/** A filled text field: 50 tall, `surface`, radius 14, backed by the BicingKit native field. */
export function Input({ inputRef, label, error, layout, ...field }: InputProps) {
  const theme = useTheme()
  const scale = useTextScale()
  const ring = error !== undefined ? theme.bad : undefined
  const height = Math.round(50 * Math.max(1, scale))
  return (
    <View layout={layout}>
      {label !== undefined ? (
        <Txt size={13.5} weight="semibold" tone="text2" layout={{ marginBottom: 6 }}>
          {label}
        </Txt>
      ) : null}
      <View layout={{ height: height, paddingHorizontal: 14 - (ring !== undefined ? 1.5 : 0), justifyContent: 'center', borderWidth: ring !== undefined ? 1.5 : 0 }} style={{ background: theme.surface, borderColor: ring, cornerRadius: radius.md, cornerCurve: 'continuous' }}>
        <Field {...field} ref={inputRef} textColor={theme.text} placeholderColor={theme.text3} fontSize={Math.round(16 * scale)} layout={{ height: height - 4 }} />
      </View>
      {error !== undefined && error !== '' ? (
        <Txt size={13} tone="bad" layout={{ marginTop: 6 }}>
          {error}
        </Txt>
      ) : null}
    </View>
  )
}
