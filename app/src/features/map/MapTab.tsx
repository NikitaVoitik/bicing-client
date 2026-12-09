import { useEffect, useMemo, useRef, useState } from 'react'
import { View, useColorScheme, useSafeAreaInsets } from 'nitro-ui-renderer'
import { MapView, type MapRef } from 'app-bicingkit'
import { getLocation, locate, useLocation } from '../../data/location'
import { prefetchPredictions } from '../../data/predictions'
import { setMapPrefs, useMapPrefs } from '../../data/prefs'
import { useLiveRefresh, useStations } from '../../data/stations'
import { ago } from '../../lib/format'
import { metresBetween } from '../../lib/geo'
import { useNav } from '../../nav'
import { useTabVisible } from '../../shell/Main'
import { gutter, radius, useTheme } from '../../theme'
import { Chip, RoundButton, Segmented } from '../../ui/Basics'
import { TAB_BAR_HEIGHT } from '../../ui/Screen'
import { Txt } from '../../ui/Txt'
import { useRideBannerSpace } from '../ride/RideBanner'

const BARCELONA = { lat: 41.3887, lon: 2.17 }
/** Closer than this to the city centre, the map opens on the owner's position. */
const NEAR_CITY_M = 25000
const STREET_SPAN = 0.012

/** The station map: live counts as coloured pins, bikes or docks, e-bikes only. */
export function MapTab() {
  const theme = useTheme()
  const scheme = useColorScheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const visible = useTabVisible('Map')
  const stations = useStations()
  const location = useLocation()
  const prefs = useMapPrefs()
  const map = useRef<MapRef>(null)
  const banner = useRideBannerSpace()
  const [selected, setSelected] = useState<string | undefined>(undefined)
  const [now, setNow] = useState(() => Date.now())

  useLiveRefresh(visible)

  // "Updated 2 min ago" stays true while the map is up.
  useEffect(() => {
    if (visible === false) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [visible])

  // The pin stays large while its sheet is open, and goes back when the map is on top again.
  useEffect(() => {
    if (visible) setSelected(undefined)
  }, [visible])

  // On first open: ask for location once, and centre on the owner when they are in or near the city.
  useEffect(() => {
    let cancelled = false
    void locate().then((position) => {
      if (cancelled || position === undefined) return
      if (metresBetween(position, BARCELONA) < NEAR_CITY_M) map.current?.setRegion({ latitude: position.lat, longitude: position.lon, latitudeDelta: STREET_SPAN, longitudeDelta: STREET_SPAN }, false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // After the first map render: predictions for every station, so a station sheet rarely waits for them.
  useEffect(() => {
    prefetchPredictions()
  }, [])

  const palette = useMemo(() => ({ good: theme.good, warn: theme.warn, bad: theme.bad, outline: theme.outline }), [theme])

  const centreOnMe = async (): Promise<void> => {
    const position = (await locate()) ?? getLocation().position
    if (position === undefined) return
    map.current?.setRegion({ latitude: position.lat, longitude: position.lon, latitudeDelta: STREET_SPAN, longitudeDelta: STREET_SPAN }, true)
  }

  const status = stations.error !== undefined ? (stations.liveAt > 0 ? `${stations.error} · counts from ${ago(stations.liveAt, now)}` : stations.error) : stations.liveAt > 0 ? `Updated ${ago(stations.liveAt, now)}${stations.source === 'smou' ? ' · SMOU' : ''}` : stations.loading ? 'Loading stations' : ''

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.bg }}>
      <MapView
        ref={map}
        stations={stations.info}
        counts={stations.live}
        mode={prefs.mode}
        ebikesOnly={prefs.ebikesOnly}
        palette={palette}
        selectedId={selected}
        showsUserLocation={location.permission === 'granted'}
        colorScheme={scheme === 'dark' ? 'dark' : 'light'}
        onSelect={(id) => {
          setSelected(id)
          nav.push('Station', { id: id })
        }}
        layout={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
      />
      <View layout={{ position: 'absolute', left: gutter, right: gutter, top: insets.top + 8, gap: 8 }}>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Segmented
            options={[
              { value: 'bikes', label: 'Bikes' },
              { value: 'docks', label: 'Docks' },
            ]}
            value={prefs.mode}
            onChange={(mode) => setMapPrefs({ mode: mode })}
            layout={{ flex: 1 }}
          />
          {prefs.mode === 'bikes' ? <Chip label="E-bikes only" selected={prefs.ebikesOnly} on="surface" onPress={() => setMapPrefs({ ebikesOnly: prefs.ebikesOnly === false })} /> : null}
        </View>
        {status !== '' ? (
          <View layout={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5 }} style={{ background: theme.bg, cornerRadius: radius.pill, opacity: 0.94 }}>
            <Txt size={12.5} weight="medium" tone={stations.error !== undefined ? 'bad' : 'text2'} lines={1}>
              {status}
            </Txt>
          </View>
        ) : null}
      </View>
      <View layout={{ position: 'absolute', right: gutter, bottom: insets.bottom + TAB_BAR_HEIGHT + banner + 16 }}>
        <RoundButton name="locate" size={48} onPress={() => void centreOnMe()} />
      </View>
    </View>
  )
}
