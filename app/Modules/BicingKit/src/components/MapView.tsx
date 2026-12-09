import { useCallback, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import type { SharedViewProps } from 'nitro-ui-renderer'
import type { MapRegion } from '../specs/MapRegion'
import type { NativeMap } from '../specs/NativeMap.nitro'
import { MapHost } from './MapHost'

/** One station pin. */
export interface MapPin {
  id: string
  lat: number
  lon: number
  /** Short text inside the pin (the count). */
  label: string
  /** `#RRGGBB`. */
  color: string
  /** Drawn faded (a station that is out of service). */
  dim?: boolean
}

/** Imperative handle of a {@link MapView}. */
export interface MapRef {
  setRegion(region: MapRegion, animated?: boolean): void
}

/** Props for {@link MapView}. */
export interface MapViewProps extends Omit<SharedViewProps, 'children'> {
  pins: readonly MapPin[]
  selectedId?: string
  showsUserLocation?: boolean
  colorScheme?: 'dark' | 'light'
  onSelect?: (id: string) => void
  onRegionChange?: (region: MapRegion) => void
  ref?: Ref<MapRef>
}

/** A MapKit map with tappable station pins. iOS only. */
export function MapView(props: MapViewProps) {
  const { onSelect, onRegionChange, ref, pins, ...hostProps } = props
  const map = useRef<NativeMap | null>(null)
  const latest = useRef(props)
  // A region asked for before the native view was attached.
  const pending = useRef<{ region: MapRegion; animated: boolean } | null>(null)

  useLayoutEffect(() => {
    latest.current = props
  })

  const attach = useCallback((view: NativeMap | null) => {
    map.current = view
    if (view === null) return
    view.setOnSelect((id) => latest.current.onSelect?.(id))
    view.setOnRegionChange((region) => latest.current.onRegionChange?.(region))
    if (pending.current !== null) {
      view.setRegion(pending.current.region, pending.current.animated)
      pending.current = null
    }
    return () => {
      view.setOnSelect(undefined)
      view.setOnRegionChange(undefined)
      map.current = null
    }
  }, [])

  useImperativeHandle(ref, () => ({
    setRegion(region, animated = true) {
      const view = map.current
      if (view === null) pending.current = { region, animated }
      else view.setRegion(region, animated)
    },
  }), [])

  return <MapHost {...hostProps} pins={JSON.stringify(pins)} ref={attach} />
}
