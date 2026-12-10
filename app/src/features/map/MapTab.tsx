import { useEffect, useMemo, useRef, useState } from 'react'
import { View, useColorScheme, useSafeAreaInsets } from 'nitro-ui-renderer'
import { MapView, type MapRef } from 'app-bicingkit'
import { useFavourites } from '../../data/favourites'
import { getLocation, locate, useLocation } from '../../data/location'
import { prefetchPredictions } from '../../data/predictions'
import { getPrefs, setPrefs, usePrefs } from '../../data/prefs'
import { useRide } from '../../data/ride'
import type { Ranked } from '../../data/ranking'
import { useLiveRefresh, useStations } from '../../data/stations'
import { ago } from '../../lib/format'
import { metresBetween, type LatLon } from '../../lib/geo'
import { useMeasured } from '../../ui/measure'
import { useNav } from '../../nav'
import { useBannerSpace } from '../../shell/banners'
import { useTabVisible } from '../../shell/Main'
import { gutter, radius, useTheme } from '../../theme'
import { RoundButton, Segmented } from '../../ui/Basics'
import { Icon } from '../../ui/Icon'
import { Pressable } from '../../ui/Pressable'
import { TAB_BAR_HEIGHT } from '../../ui/Screen'
import { Txt } from '../../ui/Txt'
import { NearbySheet, detentHeight, launchState, type Detent, type SheetList } from './NearbySheet'

const BARCELONA = { lat: 41.3887, lon: 2.17 }
/** Closer than this to the city centre, the map opens on the owner's position. */
const NEAR_CITY_M = 25000
/** Street level: about a kilometre across the screen. */
const STREET_LON_SPAN = 0.012
/** The map controls at the top: segmented row and status line. The sheet stops this far below the top inset. */
const CONTROLS = 92

/**
 * A region that shows `centre` at street level in the middle of the open part of the map. `covered`: how much more of
 * the map is hidden at the bottom than at the top, in points. MapKit fits a region to the view, so the latitude span is
 * worked out from the longitude span and the view's shape; the web preview reads it the same way.
 */
function regionAbove(centre: LatLon, width: number, height: number, covered: number) {
  const lonSpan = STREET_LON_SPAN
  const latSpan = width > 0 && height > 0 ? (lonSpan * Math.cos((centre.lat * Math.PI) / 180) * height) / width : lonSpan
  const shift = height > 0 ? (covered / 2 / height) * latSpan : 0
  return { latitude: centre.lat - shift, longitude: centre.lon, latitudeDelta: latSpan, longitudeDelta: lonSpan }
}

/** The station map: rings of live counts, bikes or docks, with the Best bet and Nearest sheet over it. */
export function MapTab() {
  const theme = useTheme()
  const scheme = useColorScheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const visible = useTabVisible('Map')
  const stations = useStations()
  const favourites = useFavourites()
  const location = useLocation()
  const prefs = usePrefs()
  const riding = useRide().open !== undefined
  const map = useRef<MapRef>(null)
  const banner = useBannerSpace()
  const [frame, size] = useMeasured()
  const [selected, setSelected] = useState<string | undefined>(undefined)
  const [now, setNow] = useState(() => Date.now())
  const [sheet, setSheet] = useState(() => launchState(getPrefs().launchView))

  useLiveRefresh(visible)

  // "Updated 2 min ago" and the arrival forecasts stay true while the map is up.
  useEffect(() => {
    if (visible === false) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [visible])

  // A station opened from a pin goes back to normal size when the map is on top again; one picked from a list stays.
  const openedFromPin = useRef(false)
  useEffect(() => {
    if (visible && openedFromPin.current) {
      openedFromPin.current = false
      setSelected(undefined)
    }
  }, [visible])

  const bottom = insets.bottom + TAB_BAR_HEIGHT + banner
  const full = Math.max(0, size.height - bottom - insets.top - CONTROLS)
  const covered = full > 0 ? detentHeight(sheet.detent, full) : 0
  // What hides the map at the bottom (sheet, banners, tab bar) less what hides it at the top (the controls): centring
  // on a point puts it in the middle of the open part between them.
  const hidden = covered + bottom - (insets.top + CONTROLS)
  const latest = useRef({ width: size.width, height: size.height, covered: hidden })
  latest.current = { width: size.width, height: size.height, covered: hidden }

  // On first open, once the map has its size (to centre above the sheet): ask for location once, and centre on the
  // owner when they are in or near the city.
  const measured = size.height > 0
  useEffect(() => {
    if (measured === false) return
    let cancelled = false
    void locate().then((position) => {
      if (cancelled || position === undefined) return
      const { width, height, covered: hidden } = latest.current
      if (metresBetween(position, BARCELONA) < NEAR_CITY_M) map.current?.setRegion(regionAbove(position, width, height, hidden), false)
    })
    return () => {
      cancelled = true
    }
  }, [measured])

  // After the first map render: predictions for every station, for Best bet and the station sheet.
  useEffect(() => {
    prefetchPredictions()
  }, [])

  const palette = useMemo(() => ({ plenty: theme.good, few: theme.warn, none: theme.bad, outline: theme.outline, ebike: theme.water, track: theme.lineStrong, ink: theme.text, disc: theme.bg }), [theme])

  const centreOn = (point: LatLon, animated: boolean): void => {
    const { width, height, covered: hidden } = latest.current
    map.current?.setRegion(regionAbove(point, width, height, hidden), animated)
  }

  const centreOnMe = async (): Promise<void> => {
    const position = (await locate()) ?? getLocation().position
    if (position === undefined) return
    centreOn(position, true)
  }

  const pick = (row: Ranked): void => {
    setSelected(row.id)
    centreOn(row.info, true)
  }

  const open = (id: string): void => {
    nav.push('Station', { id: id })
  }

  const status = stations.error !== undefined ? (stations.liveAt > 0 ? `${stations.error} · counts from ${ago(stations.liveAt, now)}` : stations.error) : stations.liveAt > 0 ? `Updated ${ago(stations.liveAt, now)}${stations.source === 'smou' ? ' · SMOU' : ''}` : stations.loading ? 'Loading stations' : ''

  return (
    <View ref={frame} layout={{ flex: 1 }} style={{ background: theme.bg }}>
      <MapView
        ref={map}
        stations={stations.info}
        counts={stations.live}
        mode={prefs.mode}
        bikeType={prefs.bikeType}
        palette={palette}
        selectedId={selected}
        favouriteIds={favourites}
        showsUserLocation={location.permission === 'granted'}
        colorScheme={scheme === 'dark' ? 'dark' : 'light'}
        onSelect={(id) => {
          openedFromPin.current = true
          setSelected(id)
          open(id)
        }}
        layout={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
      />
      <View layout={{ position: 'absolute', left: gutter, right: gutter, top: insets.top + 8, gap: 8 }}>
        <Segmented
          options={[
            { value: 'bikes', label: 'Bikes' },
            { value: 'docks', label: 'Docks' },
          ]}
          value={prefs.mode}
          onChange={(mode) => setPrefs({ mode: mode })}
        />
        <Legend docks={prefs.mode === 'docks'} status={status} bad={stations.error !== undefined} />
      </View>
      {full > 0 ? (
        <>
          {/* It rides on the sheet's edge, so at full height it would sit on the controls: there the map is mostly
              covered anyway, and the button comes back when the sheet comes down. */}
          {sheet.detent === 'full' ? null : (
            <>
              {/* Unlock sits opposite: the thumb's side is free for it. Not while riding, one bike at a time. */}
              {riding ? null : (
                <View layout={{ position: 'absolute', left: gutter, bottom: bottom + covered + 12 }}>
                  <Pressable onPress={() => nav.push('Unlock')} haptic="light" layout={{ height: 48, paddingLeft: 16, paddingRight: 20, flexDirection: 'row', alignItems: 'center', gap: 8 }} style={{ background: theme.accent, cornerRadius: 24 }}>
                    <Icon name="scan" size={20} bold color={theme.onAccent} />
                    <Txt size={15.5} weight="semibold" color={theme.onAccent} lines={1} capped>
                      {'Unlock'}
                    </Txt>
                  </Pressable>
                </View>
              )}
              <View layout={{ position: 'absolute', right: gutter, bottom: bottom + covered + 12 }}>
                <RoundButton name="locate" size={48} onPress={() => void centreOnMe()} />
              </View>
            </>
          )}
          <NearbySheet
            full={full}
            bottom={bottom}
            frame={frame}
            list={sheet.list}
            detent={sheet.detent}
            onList={(list: SheetList) => setSheet((previous) => ({ ...previous, list: list }))}
            onDetent={(detent: Detent) => setSheet((previous) => ({ ...previous, detent: detent }))}
            prefs={prefs}
            selectedId={selected}
            onPick={pick}
            onOpen={open}
            active={visible}
            now={now}
          />
        </>
      ) : null}
    </View>
  )
}

/** What the arcs mean, and how fresh the counts are, in one line over the map. */
function Legend({ docks, status, bad }: { docks: boolean; status: string; bad: boolean }) {
  const theme = useTheme()
  const key = (color: string, label: string, hollow = false) => (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View layout={{ width: 9, height: 9, borderWidth: hollow ? 2 : 0 }} style={{ background: hollow ? undefined : color, borderColor: color, cornerRadius: 5 }} />
      <Txt size={12} weight="semibold" tone="text2" lines={1}>
        {label}
      </Txt>
    </View>
  )
  return (
    <View layout={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 9, flexWrap: 'wrap' }} style={{ background: theme.bg, cornerRadius: radius.pill, opacity: 0.95 }}>
      {docks ? key(theme.good, 'free docks') : key(theme.good, 'mechanical')}
      {docks ? null : key(theme.water, 'e-bike')}
      {docks ? key(theme.lineStrong, 'bikes') : key(theme.lineStrong, 'free dock')}
      {status !== '' ? (
        <Txt size={12} weight="medium" tone={bad ? 'bad' : 'text3'} lines={1}>
          {status}
        </Txt>
      ) : null}
    </View>
  )
}
