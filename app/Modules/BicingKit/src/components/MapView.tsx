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

/** What a station holds. `status` other than `IN_SERVICE` draws the ring faded with a cross. Mechanical = bikes − electric. */
export interface MapCounts {
  bikes: number
  electric: number
  docks: number
  status: string
}

/** Ring colours, `#RRGGBB`. */
export interface MapPalette {
  /** The mechanical arc, and the free-docks arc in docks mode (the legend's green). */
  plenty: string
  /** 1 to 4. Unused by the rings, which colour arcs by kind; kept for the palette's order. */
  few: string
  /** None: the dashed ring and its 0. */
  none: string
  /** Out of service, or no counts yet. */
  outline: string
  /** The e-bike arc. */
  ebike: string
  /** The empty part of the ring (free docks). */
  track: string
  /** The number. */
  ink: string
  /** The ring's centre. */
  disc: string
}

/** Which bikes the number in a ring counts. */
export type MapBikeType = 'any' | 'ebike' | 'mechanical'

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
  bikeType: MapBikeType
  palette: MapPalette
  selectedId?: string
  /** Favourite station ids: kept in view over other stations where rings collide. */
  favouriteIds?: readonly string[]
  showsUserLocation?: boolean
  colorScheme?: 'dark' | 'light'
  onSelect?: (id: string) => void
  /** Set it only when needed: without it, moving the map never calls into JavaScript. */
  onRegionChange?: (region: MapRegion) => void
  ref?: Ref<MapRef>
}

/** A MapKit map with tappable station rings, clustered natively. iOS only. */
export function MapView(props: MapViewProps) {
  const { onSelect, onRegionChange, ref, stations, counts, palette, favouriteIds, ...hostProps } = props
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

  const colors = `${palette.plenty},${palette.few},${palette.none},${palette.outline},${palette.ebike},${palette.track},${palette.ink},${palette.disc}`
  return <MapHost {...hostProps} palette={colors} favouriteIds={favouriteIds?.join(',') ?? ''} ref={attach} />
}
