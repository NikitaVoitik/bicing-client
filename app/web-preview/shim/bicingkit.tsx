// `app-bicingkit` for the browser: the map as a flat projection with the real pins, grouped where they overlap as MapKit's
// clustering groups them, the field as an <input>, and the services (Keychain, location, foreground, haptics) as in-memory
// stand-ins.
import { useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react'
import { seed, setFocusedField, urlParams } from './env'
import { layoutCss, styleCss } from './renderer'

export type MapRegion = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number }
export type GeoPosition = { latitude: number; longitude: number; accuracy: number; timestamp: number }
export type LocationPermission = 'granted' | 'denied' | 'undetermined'
export interface MapStation { id: string; lat: number; lon: number }
export interface MapCounts { bikes: number; electric: number; docks: number; status: string }
export interface MapPalette { plenty: string; few: string; none: string; outline: string; ebike: string; track: string; ink: string; disc: string }
export type MapBikeType = 'any' | 'ebike' | 'mechanical'
export interface MapRef { setRegion(region: MapRegion, animated?: boolean): void }

type Shared = { layout?: Record<string, unknown>; style?: Record<string, unknown>; isUserInteractionEnabled?: boolean }

export interface MapViewProps extends Shared {
  stations: ReadonlyMap<string, MapStation>
  counts: ReadonlyMap<string, MapCounts>
  mode: 'bikes' | 'docks'
  bikeType: MapBikeType
  palette: MapPalette
  selectedId?: string
  favouriteIds?: readonly string[]
  showsUserLocation?: boolean
  colorScheme?: 'dark' | 'light'
  onSelect?: (id: string) => void
  onRegionChange?: (region: MapRegion) => void
  ref?: Ref<MapRef>
}

const START: MapRegion = { latitude: 41.3887, longitude: 2.17, latitudeDelta: 0.035, longitudeDelta: 0.035 }

type Level = 'unknown' | 'closed' | 'none' | 'few' | 'plenty'
type Look = { level: Level; label: string; mechanical: number; electric: number; docks: number }

/** The same rule as the native rings (RingLook in StationAnnotation.swift). */
function ringLook(counts: MapCounts | undefined, mode: 'bikes' | 'docks', bikeType: MapBikeType): Look {
  if (counts === undefined) return { level: 'unknown', label: '–', mechanical: 0, electric: 0, docks: 0 }
  if (counts.status !== 'IN_SERVICE') return { level: 'closed', label: '×', mechanical: 0, electric: 0, docks: 0 }
  const mechanical = Math.max(0, counts.bikes - counts.electric)
  const count = mode === 'docks' ? counts.docks : bikeType === 'ebike' ? counts.electric : bikeType === 'mechanical' ? mechanical : counts.bikes
  return { level: count <= 0 ? 'none' : count <= 4 ? 'few' : 'plenty', label: String(count), mechanical: mechanical, electric: counts.electric, docks: counts.docks }
}

const MIN_ARC = 0.07
const GAP = 0.012

/** One ring as SVG, drawn as StationPinView / RingLayers draws it. */
function Ring({ look, size, line, mode, bikeType, palette, font, inverted = false }: { look: Look; size: number; line: number; mode: 'bikes' | 'docks'; bikeType: MapBikeType; palette: MapPalette; font: number; inverted?: boolean }) {
  const c = size / 2
  const r = c - line / 2 - 1
  const circumference = 2 * Math.PI * r
  const dim = look.level === 'unknown' || look.level === 'closed'
  const quiet = dim || look.level === 'none'
  // Kind colours only, as in RingLayers.apply: the number carries the level.
  const kindColor = palette.plenty
  const parts: [number, string, number][] = []
  if (dim === false) {
    if (mode === 'docks') parts.push([look.docks, kindColor, 1])
    else {
      parts.push([look.mechanical, bikeType === 'ebike' ? palette.outline : kindColor, bikeType === 'ebike' ? 0.55 : 1])
      parts.push([look.electric, palette.ebike, bikeType === 'mechanical' ? 0.4 : 1])
    }
  }
  const total = Math.max(1, look.mechanical + look.electric + look.docks)
  let start = 0
  const arcs = parts.map(([count, color, opacity], index) => {
    if (count <= 0) return null
    const end = Math.min(1, start + Math.max(count / total, MIN_ARC))
    const full = start === 0 && end >= 1
    const from = full ? 0 : start + GAP
    const to = full ? 1 : Math.max(from, end - GAP)
    start = end
    return <circle key={index} cx={c} cy={c} r={r} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={line} strokeDasharray={`${(to - from) * circumference} ${circumference}`} strokeDashoffset={-from * circumference} transform={`rotate(-90 ${c} ${c})`} />
  })
  const dash = look.level === 'none' ? `${(circumference / 12) * 0.55} ${(circumference / 12) * 0.45}` : undefined
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', opacity: dim ? 0.55 : 1, overflow: 'visible', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.25))' }}>
      <circle cx={c} cy={c} r={c - 0.5} fill={inverted ? palette.ink : palette.disc} />
      <circle cx={c} cy={c} r={r} fill="none" stroke={quiet ? palette.outline : palette.track} strokeWidth={line} strokeDasharray={dash} transform={`rotate(-90 ${c} ${c})`} />
      {arcs}
      <text x={c} y={c + 0.5} textAnchor="middle" dominantBaseline="central" fontSize={look.label.length > 1 && font < 16 ? font - 1.5 : font} fontWeight={700} fill={inverted ? palette.disc : quiet ? palette.outline : palette.ink} style={{ fontFamily: 'system-ui', fontVariantNumeric: 'tabular-nums' }}>
        {look.label}
      </text>
    </svg>
  )
}

/** A ring on screen: where it is, how wide, and how it competes for room (as StationPinView sets it). */
type Placed = { station: MapStation; counts: MapCounts | undefined; look: Look; x: number; y: number; d: number; priority: number; small: boolean }
/** One station, or a group of stations whose rings overlap (MKClusterAnnotation): drawn at their centre. */
type Group = { members: Placed[]; x: number; y: number; d: number }

/** StationClusterView's sizes. */
function groupSize(count: number): number {
  return count > 20 ? 48 : count > 6 ? 42 : 38
}

function sizeOf(group: Group): number {
  return group.members.length > 1 ? groupSize(group.members.length) : (group.members[0]?.d ?? 34)
}

/** Circular collision bounds, as `collisionMode = .circle`. */
function overlaps(a: { x: number; y: number; d: number }, b: { x: number; y: number; d: number }): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < (a.d + b.d) / 2
}

function centre(group: Group): void {
  group.x = group.members.reduce((sum, member) => sum + member.x, 0) / group.members.length
  group.y = group.members.reduce((sum, member) => sum + member.y, 0) / group.members.length
  group.d = sizeOf(group)
}

/**
 * MapKit's clustering, approximated in screen space: rings are taken in display-priority order (favourites, then rings
 * with a number, then empty, closed and unknown ones) and join the first group they overlap; groups that come to
 * overlap are merged until none do. The selected ring is never grouped and hides nothing: on the phone it takes no
 * part in collisions (`collisionMode = .none`) and is drawn on top of its neighbours.
 */
function clusterRings(rings: Placed[]): Group[] {
  const order = [...rings].sort((a, b) => b.priority - a.priority || a.station.id.localeCompare(b.station.id))
  let groups: Group[] = []
  for (const ring of order) {
    const into = groups.find((group) => overlaps(group, ring))
    if (into === undefined) groups.push({ members: [ring], x: ring.x, y: ring.y, d: ring.d })
    else {
      into.members.push(ring)
      centre(into)
    }
  }
  for (let pass = 0; pass < 12; pass += 1) {
    let merged = false
    const next: Group[] = []
    for (const group of groups) {
      const into = next.find((other) => overlaps(other, group))
      if (into === undefined) next.push(group)
      else {
        into.members.push(...group.members)
        centre(into)
        merged = true
      }
    }
    groups = next
    if (merged === false) break
  }
  return groups
}

/** A group's look: the members' counts summed, out-of-service and unknown members adding nothing (RingLook(group:)). */
function groupLook(members: Placed[], mode: 'bikes' | 'docks', bikeType: MapBikeType): Look {
  const sum: MapCounts = { bikes: 0, electric: 0, docks: 0, status: 'IN_SERVICE' }
  for (const member of members) {
    if (member.counts === undefined || member.counts.status !== 'IN_SERVICE') continue
    sum.bikes += member.counts.bikes
    sum.electric += member.counts.electric
    sum.docks += member.counts.docks
  }
  return ringLook(sum, mode, bikeType)
}

export function MapView({ stations, counts, mode, bikeType, palette, selectedId, favouriteIds, showsUserLocation, colorScheme, onSelect, layout, style, ref }: MapViewProps) {
  const box = useRef<HTMLDivElement>(null)
  const [region, setRegion] = useState<MapRegion>(START)
  const [size, setSize] = useState({ width: 390, height: 844 })
  useLayoutEffect(() => {
    const node = box.current
    if (node !== null) setSize({ width: node.clientWidth, height: node.clientHeight })
  }, [])
  useImperativeHandle(ref, () => ({ setRegion: (next) => setRegion(next) }), [])
  const dark = colorScheme === 'dark'
  // Equal scale on both axes, from the latitude span over the height.
  const scale = size.height / region.latitudeDelta
  const lonScale = scale * Math.cos((region.latitude * Math.PI) / 180)
  const place = (lat: number, lon: number) => ({ x: size.width / 2 + (lon - region.longitude) * lonScale, y: size.height / 2 - (lat - region.latitude) * scale })
  const css: CSSProperties = { ...layoutCss(layout as never), ...styleCss(style as never), overflow: 'hidden', isolation: 'isolate', background: dark ? '#1d2126' : '#ece9e2', backgroundImage: `linear-gradient(${dark ? '#2a2f35' : '#dedad1'} 1px, transparent 1px), linear-gradient(90deg, ${dark ? '#2a2f35' : '#dedad1'} 1px, transparent 1px)`, backgroundSize: '48px 48px' }
  const position = showsUserLocation === true ? position_() : undefined
  const favourites = new Set(favouriteIds ?? [])

  // Every ring near the screen, with StationPinView's sizes and display priorities.
  const rings: Placed[] = []
  let selected: Placed | undefined
  for (const station of stations.values()) {
    const at = place(station.lat, station.lon)
    if (at.x < -60 || at.y < -60 || at.x > size.width + 60 || at.y > size.height + 60) continue
    const stationCounts = counts.get(station.id)
    const look = ringLook(stationCounts, mode, bikeType)
    const small = look.level === 'unknown' || look.level === 'closed' || look.level === 'none'
    const big = station.id === selectedId
    const ring: Placed = { station: station, counts: stationCounts, look: look, x: at.x, y: at.y, d: big ? 54 : small ? 26 : 34, priority: big ? 1000 : favourites.has(station.id) ? 900 : small ? 250 : 750, small: small }
    if (big) selected = ring
    else rings.push(ring)
  }
  const groups = clusterRings(rings)

  // A tap on a group zooms in on its members, as the map does natively.
  const zoomTo = (members: Placed[]): void => {
    const lats = members.map((member) => member.station.lat)
    const lons = members.map((member) => member.station.lon)
    const latSpan = Math.max(...lats) - Math.min(...lats)
    const lonSpan = (Math.max(...lons) - Math.min(...lons)) * Math.cos((region.latitude * Math.PI) / 180) * (size.height / size.width)
    setRegion({
      latitude: (Math.max(...lats) + Math.min(...lats)) / 2,
      longitude: (Math.max(...lons) + Math.min(...lons)) / 2,
      latitudeDelta: Math.max(0.002, Math.max(latSpan, lonSpan) * 2.2),
      longitudeDelta: region.longitudeDelta,
    })
  }

  const pin = (ring: Placed, big: boolean) => (
    <div
      key={ring.station.id}
      data-station={ring.station.id}
      onClick={() => onSelect?.(ring.station.id)}
      style={{ position: 'absolute', left: ring.x - ring.d / 2, top: ring.y - ring.d / 2, width: ring.d, height: ring.d, cursor: 'pointer', zIndex: big ? 4 : ring.priority === 900 ? 3 : ring.small ? 1 : 2 }}
    >
      <Ring look={ring.look} size={ring.d} line={big ? 6 : ring.small ? 2.5 : 4.5} mode={mode} bikeType={bikeType} palette={palette} font={big ? 20 : ring.small ? 10.5 : 13} />
    </div>
  )

  return (
    <div ref={box} className="nv" style={css}>
      {groups.map((group) => {
        const only = group.members[0]
        if (group.members.length === 1 && only !== undefined) return pin(only, false)
        const ids = group.members.map((member) => member.station.id)
        return (
          <div
            key={`group-${ids.join('-')}`}
            data-cluster={ids.join(',')}
            onClick={() => zoomTo(group.members)}
            style={{ position: 'absolute', left: group.x - group.d / 2, top: group.y - group.d / 2, width: group.d, height: group.d, cursor: 'pointer', zIndex: 2 }}
          >
            <Ring look={groupLook(group.members, mode, bikeType)} size={group.d} line={5} mode={mode} bikeType={bikeType} palette={palette} font={13} inverted />
          </div>
        )
      })}
      {selected !== undefined ? pin(selected, true) : null}
      {position !== undefined ? (
        (() => {
          const at = place(position.latitude, position.longitude)
          return <div style={{ position: 'absolute', left: at.x - 9, top: at.y - 9, width: 18, height: 18, borderRadius: 9, background: '#0a84ff', border: '3px solid #fff', boxSizing: 'border-box', zIndex: 5 }} />
        })()
      ) : null}
    </div>
  )
}

function position_(): GeoPosition | undefined {
  const raw = urlParams.get('at')
  if (raw === null) return undefined
  const [lat, lon] = raw.split(',').map(Number)
  if (lat === undefined || lon === undefined || Number.isFinite(lat) === false || Number.isFinite(lon) === false) return undefined
  return { latitude: lat, longitude: lon, accuracy: 10, timestamp: Date.now() }
}

export interface FieldRef { setText(text: string): void; focus(): void; blur(): void }
export interface FieldProps extends Shared {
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

export function Field({ defaultValue, placeholder, secure, keyboard, textColor, placeholderColor, fontSize = 16, onChangeText, onSubmit, layout, style, ref }: FieldProps) {
  const input = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => ({
    setText: (text) => {
      if (input.current !== null) input.current.value = text
    },
    focus: () => input.current?.focus(),
    blur: () => input.current?.blur(),
  }), [])
  const css: CSSProperties = { ...layoutCss(layout as never), ...styleCss(style as never), border: 0, outline: 0, background: 'transparent', color: textColor, font: `500 ${fontSize}px system-ui`, ['--ph' as string]: placeholderColor }
  return (
    <input
      ref={input}
      className="nv"
      style={css}
      defaultValue={defaultValue}
      placeholder={placeholder}
      type={secure === true ? 'password' : keyboard === 'email' ? 'email' : 'text'}
      inputMode={keyboard === 'number' ? 'numeric' : keyboard === 'email' ? 'email' : 'text'}
      onChange={(event) => onChangeText?.(event.target.value)}
      onFocus={() => setFocusedField({ keyboard: keyboard ?? 'default', doneBar: false, appearance: 'auto' })}
      onBlur={() => setFocusedField(undefined)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onSubmit?.()
      }}
    />
  )
}

const vault = new Map<string, string>(Object.entries(seed.vault ?? {}))

export const Device = {
  secureGet: (key: string): string => vault.get(key) ?? '',
  secureSet: (key: string, value: string): boolean => {
    vault.set(key, value)
    return true
  },
  secureRemove: (key: string): void => {
    vault.delete(key)
  },
  modelIdentifier: (): string => 'iPhone14,5',
  fontScale: (): number => Number(urlParams.get('textScale') ?? '1') || 1,
  isActive: (): boolean => true,
  setOnActiveChange: (_callback: ((active: boolean) => void) | undefined): void => {},
  hapticSelection: (): void => {},
  hapticImpact: (_strength: number): void => {},
}

export const Location = {
  getPermission: (): LocationPermission => (urlParams.get('at') !== null ? 'granted' : 'undetermined'),
  requestPermission: (): Promise<LocationPermission> => Promise.resolve(urlParams.get('at') !== null ? 'granted' : 'denied'),
  currentPosition: (): Promise<GeoPosition> => {
    const position = position_()
    return position !== undefined ? Promise.resolve(position) : Promise.reject(new Error('No position in the preview'))
  },
}

export type ScannerState = 'starting' | 'running' | 'stopped' | 'denied' | 'unavailable'
export interface ScannerProps extends Shared {
  active: boolean
  torch?: boolean
  onCode: (text: string) => void
  onState?: (state: ScannerState) => void
}

/**
 * The camera, faked: a dark street scene. `cam=denied` or `cam=unavailable` reports that state; `qr=<text>` reads that
 * text once, 0.8 s after the camera starts.
 */
export function Scanner({ active, torch, onCode, onState, layout, style }: ScannerProps) {
  const latest = useRef({ onCode, onState })
  latest.current = { onCode, onState }
  const read = useRef(false)
  useLayoutEffect(() => {
    const cam = urlParams.get('cam')
    if (cam === 'denied' || cam === 'unavailable') {
      latest.current.onState?.(cam)
      return
    }
    if (active === false) {
      latest.current.onState?.('stopped')
      return
    }
    latest.current.onState?.('running')
    const qr = urlParams.get('qr')
    if (qr === null || read.current) return
    const timer = setTimeout(() => {
      read.current = true
      latest.current.onCode(qr)
    }, 800)
    return () => clearTimeout(timer)
  }, [active])
  const css: CSSProperties = {
    ...layoutCss(layout as never),
    ...styleCss(style as never),
    background: torch === true ? 'radial-gradient(circle at 50% 45%, #8a8f86 0%, #3a3d39 45%, #121312 100%)' : 'radial-gradient(circle at 50% 45%, #4b504a 0%, #262826 45%, #0b0c0b 100%)',
  }
  return <div style={css} />
}
