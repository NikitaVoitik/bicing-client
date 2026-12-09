import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import { NativeField } from '../specs/NativeField.nitro'

/** Props of the native field host. */
export interface FieldHostProps extends Omit<SharedViewProps, 'children'> {
  placeholder?: string
  secure?: boolean
  keyboard?: string
  contentType?: string
  returnKey?: string
  textColor?: string
  placeholderColor?: string
  fontSize?: number
}

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    BicingField: { view: NativeField; props: FieldHostProps }
  }
}

/** Internal host for {@link Field}. */
export const FieldHost = registerView('BicingField', () => new NativeField(), {
  ...viewPropsSetters,
  placeholder: (view, value) => { view.placeholder = value ?? '' },
  secure: (view, value) => { view.secure = value ?? false },
  keyboard: (view, value) => { view.keyboard = value ?? 'default' },
  contentType: (view, value) => { view.contentType = value ?? '' },
  returnKey: (view, value) => { view.returnKey = value ?? 'default' },
  textColor: (view, value) => { view.textColor = value ?? '#000000' },
  placeholderColor: (view, value) => { view.placeholderColor = value ?? '#888888' },
  fontSize: (view, value) => { view.fontSize = value ?? 16 },
})
