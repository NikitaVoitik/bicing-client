// `app-bicingkit` for the browser: the map as a flat projection with the real pins, the field as an <input>, and
// the services (Keychain, location, foreground, haptics) as in-memory stand-ins.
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
  const levelColor = look.level === 'plenty' ? palette.plenty : look.level === 'few' ? palette.few : palette.outline
  const parts: [number, string, number][] = []
  if (dim === false) {
    if (mode === 'docks') parts.push([look.docks, levelColor, 1])
    else {
      parts.push([look.mechanical, bikeType === 'ebike' ? palette.outline : look.level === 'none' ? palette.outline : levelColor, bikeType === 'ebike' ? 0.55 : 1])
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

export function MapView({ stations, counts, mode, bikeType, palette, selectedId, showsUserLocation, colorScheme, onSelect, layout, style, ref }: MapViewProps) {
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
  return (
    <div ref={box} className="nv" style={css}>
      {[...stations.values()].map((station) => {
        const look = ringLook(counts.get(station.id), mode, bikeType)
        const at = place(station.lat, station.lon)
        if (at.x < -30 || at.y < -30 || at.x > size.width + 30 || at.y > size.height + 30) return null
        const big = station.id === selectedId
        const small = look.level === 'unknown' || look.level === 'closed' || look.level === 'none'
        const d = big ? 54 : small ? 26 : 34
        return (
          <div
            key={station.id}
            data-station={station.id}
            onClick={() => onSelect?.(station.id)}
            style={{ position: 'absolute', left: at.x - d / 2, top: at.y - d / 2, width: d, height: d, cursor: 'pointer', zIndex: big ? 3 : small ? 1 : 2 }}
          >
            <Ring look={look} size={d} line={big ? 6 : small ? 2.5 : 4.5} mode={mode} bikeType={bikeType} palette={palette} font={big ? 20 : small ? 10.5 : 13} />
          </div>
        )
      })}
      {position !== undefined ? (
        (() => {
          const at = place(position.latitude, position.longitude)
          return <div style={{ position: 'absolute', left: at.x - 9, top: at.y - 9, width: 18, height: 18, borderRadius: 9, background: '#0a84ff', border: '3px solid #fff', boxSizing: 'border-box', zIndex: 4 }} />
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
  keyboard?: 'default' | 'email' | 'number'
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
