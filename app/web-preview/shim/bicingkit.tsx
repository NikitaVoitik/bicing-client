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
export interface MapPalette { good: string; warn: string; bad: string; outline: string }
export interface MapRef { setRegion(region: MapRegion, animated?: boolean): void }

type Shared = { layout?: Record<string, unknown>; style?: Record<string, unknown>; isUserInteractionEnabled?: boolean }

export interface MapViewProps extends Shared {
  stations: ReadonlyMap<string, MapStation>
  counts: ReadonlyMap<string, MapCounts>
  mode: 'bikes' | 'docks'
  ebikesOnly: boolean
  palette: MapPalette
  selectedId?: string
  showsUserLocation?: boolean
  colorScheme?: 'dark' | 'light'
  onSelect?: (id: string) => void
  onRegionChange?: (region: MapRegion) => void
  ref?: Ref<MapRef>
}

const START: MapRegion = { latitude: 41.3887, longitude: 2.17, latitudeDelta: 0.035, longitudeDelta: 0.035 }

/** The same label and colour rule as the native pins (StationAnnotation.restyle). */
function pinLook(counts: MapCounts | undefined, mode: 'bikes' | 'docks', ebikesOnly: boolean, palette: MapPalette): { label: string; color: string; dim: boolean } {
  if (counts === undefined) return { label: '–', color: palette.outline, dim: true }
  if (counts.status !== 'IN_SERVICE') return { label: '×', color: palette.outline, dim: true }
  const count = mode === 'docks' ? counts.docks : ebikesOnly ? counts.electric : counts.bikes
  return { label: String(count), color: count === 0 ? palette.bad : count <= 2 ? palette.warn : palette.good, dim: false }
}

export function MapView({ stations, counts, mode, ebikesOnly, palette, selectedId, showsUserLocation, colorScheme, onSelect, layout, style, ref }: MapViewProps) {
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
        const pin = { ...station, ...pinLook(counts.get(station.id), mode, ebikesOnly, palette) }
        const at = place(pin.lat, pin.lon)
        if (at.x < -30 || at.y < -30 || at.x > size.width + 30 || at.y > size.height + 30) return null
        const big = pin.id === selectedId
        const d = big ? 42 : 30
        return (
          <div
            key={pin.id}
            onClick={() => onSelect?.(pin.id)}
            style={{ position: 'absolute', left: at.x - d / 2, top: at.y - d / 2, width: d, height: d, borderRadius: d / 2, background: pin.color, opacity: pin.dim === true ? 0.45 : 1, border: '2px solid #fff', boxSizing: 'border-box', boxShadow: '0 1px 2px rgba(0,0,0,.25)', color: '#fff', font: `700 ${big ? 16 : 12}px system-ui`, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: big ? 2 : 1 }}
          >
            {pin.label}
          </div>
        )
      })}
      {position !== undefined ? (
        (() => {
          const at = place(position.latitude, position.longitude)
          return <div style={{ position: 'absolute', left: at.x - 9, top: at.y - 9, width: 18, height: 18, borderRadius: 9, background: '#0a84ff', border: '3px solid #fff', boxSizing: 'border-box', zIndex: 3 }} />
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
