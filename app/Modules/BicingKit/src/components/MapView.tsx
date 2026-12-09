import { useCallback, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import type { SharedViewProps } from 'nitro-ui-renderer'
import type { MapRegion } from '../specs/MapRegion'
import type { NativeMap } from '../specs/NativeMap.nitro'
import { MapHost } from './MapHost'
import { syncMap, type Sent } from './mapSync'

/** Where a station is. */
export interface MapStation {
  id: string
  lat: number
  lon: number
}

/** What a station holds. `status` other than `IN_SERVICE` draws the pin faded with a cross. */
export interface MapCounts {
  bikes: number
  electric: number
  docks: number
  status: string
}

/** Pin colours, `#RRGGBB`: 3 or more, 1 or 2, none, out of service (or no counts yet). */
export interface MapPalette {
  good: string
  warn: string
  bad: string
  outline: string
}

/** Imperative handle of a {@link MapView}. */
export interface MapRef {
  setRegion(region: MapRegion, animated?: boolean): void
}

/** Props for {@link MapView}. */
export interface MapViewProps extends Omit<SharedViewProps, 'children'> {
  /** Every station by id. A new map object re-sends the set (keep it stable between renders). */
  stations: ReadonlyMap<string, MapStation>
  /** Counts by station id. Only entries that changed since the last render are sent to native. */
  counts: ReadonlyMap<string, MapCounts>
  mode: 'bikes' | 'docks'
  ebikesOnly: boolean
  palette: MapPalette
  selectedId?: string
  showsUserLocation?: boolean
  colorScheme?: 'dark' | 'light'
  onSelect?: (id: string) => void
  /** Set it only when needed: without it, moving the map never calls into JavaScript. */
  onRegionChange?: (region: MapRegion) => void
  ref?: Ref<MapRef>
}

/** A MapKit map with tappable station pins, clustered natively. iOS only. */
export function MapView(props: MapViewProps) {
  const { onSelect, onRegionChange, ref, stations, counts, palette, ...hostProps } = props
  const map = useRef<NativeMap | null>(null)
  const latest = useRef(props)
  const sent = useRef<Sent>({ stations: undefined, counts: new Map() })
  // A region asked for before the native view was attached.
  const pending = useRef<{ region: MapRegion; animated: boolean } | null>(null)

  useLayoutEffect(() => {
    latest.current = props
  })

  useLayoutEffect(() => {
    if (map.current !== null) syncMap(map.current, stations, counts, sent.current)
  }, [stations, counts])

  const attach = useCallback((view: NativeMap | null) => {
    map.current = view
    if (view === null) return
    view.setOnSelect((id) => latest.current.onSelect?.(id))
    // Only a listener makes the map call into JavaScript when it stops moving.
    if (latest.current.onRegionChange !== undefined) view.setOnRegionChange((region) => latest.current.onRegionChange?.(region))
    sent.current = { stations: undefined, counts: new Map() }
    syncMap(view, latest.current.stations, latest.current.counts, sent.current)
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

  return <MapHost {...hostProps} palette={`${palette.good},${palette.warn},${palette.bad},${palette.outline}`} ref={attach} />
}
