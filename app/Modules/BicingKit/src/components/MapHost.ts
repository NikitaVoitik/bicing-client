import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import { NativeMap } from '../specs/NativeMap.nitro'

/** Props of the native map host. */
export interface MapHostProps extends Omit<SharedViewProps, 'children'> {
  pins: string
  selectedId?: string
  showsUserLocation?: boolean
  colorScheme?: string
}

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    BicingMap: { view: NativeMap; props: MapHostProps }
  }
}

/** Internal host for {@link MapView}. */
export const MapHost = registerView('BicingMap', () => new NativeMap(), {
  ...viewPropsSetters,
  colorScheme: (view, scheme) => { view.colorScheme = scheme ?? '' },
  showsUserLocation: (view, shows) => { view.showsUserLocation = shows ?? false },
  selectedId: (view, id) => { view.selectedId = id ?? '' },
  pins: (view, pins) => { view.pins = pins ?? '[]' },
})
