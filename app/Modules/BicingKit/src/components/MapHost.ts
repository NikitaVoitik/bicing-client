import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import { NativeMap } from '../specs/NativeMap.nitro'

/** Props of the native map host. Stations and counts go through methods, not props (see MapView). */
export interface MapHostProps extends Omit<SharedViewProps, 'children'> {
  mode: string
  bikeType: string
  palette: string
  selectedId?: string
  favouriteIds?: string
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
  favouriteIds: (view, ids) => { view.favouriteIds = ids ?? '' },
  mode: (view, mode) => { view.mode = mode ?? 'bikes' },
  bikeType: (view, type) => { view.bikeType = type ?? 'any' },
  palette: (view, palette) => { view.palette = palette ?? '' },
})
