import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import { NativeScanner } from '../specs/NativeScanner.nitro'

/** Props of the native scanner host. */
export interface ScannerHostProps extends Omit<SharedViewProps, 'children'> {
  active?: boolean
  torch?: boolean
}

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    BicingScanner: { view: NativeScanner; props: ScannerHostProps }
  }
}

/** Internal host for {@link Scanner}. */
export const ScannerHost = registerView('BicingScanner', () => new NativeScanner(), {
  ...viewPropsSetters,
  active: (view, value) => { view.active = value ?? false },
  torch: (view, value) => { view.torch = value ?? false },
})
