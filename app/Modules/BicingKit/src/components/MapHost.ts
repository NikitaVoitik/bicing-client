import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import { NativeMap } from '../specs/NativeMap.nitro'

/** Props of the native map host. Stations and counts go through methods, not props (see MapView). */
export interface MapHostProps extends Omit<SharedViewProps, 'children'> {
  mode: string
  ebikesOnly: boolean
  palette: string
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
  mode: (view, mode) => { view.mode = mode ?? 'bikes' },
  ebikesOnly: (view, on) => { view.ebikesOnly = on ?? false },
  palette: (view, palette) => { view.palette = palette ?? '' },
})
