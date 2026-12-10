import { useEffect, useState } from 'react'
import { View } from 'nitro-ui-renderer'
import { Linking } from 'nitro-ui-core'
import { restoreFavourites, getFavourites, toggleFavourite, useFavourites } from '../../data/favourites'
import { useLocation } from '../../data/location'
import { likelihood, useStationPredictions, type Likelihood } from '../../data/predictions'
import { usePrefs } from '../../data/prefs'
import { useReservation } from '../../data/reservation'
import { arrivalProbability, bikesOf, chanceOf, forecastPercent, walkMinutes } from '../../data/ranking'
import { isInService, useLiveRefresh, useStations, type StationLive } from '../../data/stations'
import { ago, clock, counted, distance, stationName } from '../../lib/format'
import { metresBetween } from '../../lib/geo'
import type { ScreenMap, ScreenProps } from '../../nav'
import { HALF_SHEET } from '../../nav'
import { radius, useTheme } from '../../theme'
import { Button, Card, Empty, GroupHead, RoundButton } from '../../ui/Basics'
import { Icon, type IconName } from '../../ui/Icon'
import { Screen } from '../../ui/Screen'
import { toast } from '../../ui/Toast'
import { Txt } from '../../ui/Txt'
import { countColor } from '../map/pins'
import { chanceColor, typeWord, verdictLine } from '../map/NearbySheet'
import { ReservePanel } from './ReservePanel'

const STATUS_WORDS: Record<string, string> = { NOT_IN_SERVICE: 'Out of service', PLANNED: 'Not open yet', MAINTENANCE: 'Under maintenance' }

/** One station: what it holds now, what it is likely to hold soon, and the way there. */
export function StationScreen({ route, navigation }: ScreenProps<'Station'>) {
  const id = route.params.id
  const theme = useTheme()
  const prefs = usePrefs()
  const stations = useStations()
  const favourites = useFavourites()
  const location = useLocation()
  const [now, setNow] = useState(() => Date.now())
  useLiveRefresh(true)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [])

  const info = stations.info.get(id)
  const live = stations.live.get(id)
  const favourite = favourites.includes(id)
  const predictions = useStationPredictions(id, now)
  const reservation = useReservation()

  // A refusal's message and its ways on fill most of a half sheet and would hide the counts, so the sheet opens to full
  // height while it shows. It stays full through a retry (the failure clears while the request runs) and goes back to
  // half once the refusal is dismissed or a reservation is made.
  const refusedHere = reservation.failure?.stationId === id
  const [tall, setTall] = useState(false)
  if (refusedHere && tall === false) setTall(true)
  else if (tall && refusedHere === false && reservation.pending === undefined) setTall(false)
  useEffect(() => {
    navigation.setOptions({ sheetAllowedDetents: tall ? [1] : HALF_SHEET.sheetAllowedDetents })
  }, [tall])

  if (info === undefined) {
    return (
      <Screen title="Station" back="close">
        <Empty title="This station is no longer in the Bicing list." />
      </Screen>
    )
  }

  const metres = location.position !== undefined ? metresBetween(location.position, info) : undefined
  const away = metres !== undefined ? distance(metres) : undefined
  const walk = metres !== undefined ? walkMinutes(metres) : undefined
  const preferred = bikesOf(live, prefs.bikeType)
  // The arrival verdict: between the live count now and the forecasts either side of the walk there.
  const rows = predictions.rows
  const arrival =
    walk !== undefined && rows !== undefined ? { probability: arrivalProbability(walk, preferred, (offset) => rows.find((row) => row.offset === offset)?.probability) } : undefined
  const inService = isInService(live)
  const statusWord = live === undefined ? undefined : inService ? undefined : (STATUS_WORDS[live.status] ?? 'Out of service')
  const subtitleParts = [`No. ${info.id}`, away, live !== undefined ? `updated ${ago(live.updatedAt, now)}` : undefined].filter((part): part is string => part !== undefined)

  const toggle = (): void => {
    const before = getFavourites()
    const added = toggleFavourite(id)
    if (added) toast('Added to favourites')
    else toast('Removed from favourites', { actionLabel: 'Undo', onAction: () => restoreFavourites(before) })
  }

  const directions = (): void => {
    void Linking.openURL(`https://maps.apple.com/?daddr=${info.lat},${info.lon}&dirflg=w`)
  }

  // After reserving elsewhere (a refusal's "Reserve at …"), the sheet moves to that station.
  const move = (next: string): void => {
    if (next === id) return
    navigation.setParams({ id: next })
  }

  return (
    <Screen
      title={stationName(info.name)}
      subtitle={subtitleParts.join(' · ')}
      back="close"
      right={
        <>
          <RoundButton name="walk" onPress={directions} />
          <RoundButton name={favourite ? 'star-filled' : 'star'} color={favourite ? theme.gold : undefined} onPress={toggle} />
        </>
      }
      footer={<ReservePanel info={info} live={live} onMove={move} />}
    >
      {statusWord !== undefined ? (
        <Txt size={15} weight="semibold" tone="bad" layout={{ marginBottom: 10 }}>
          {statusWord}
        </Txt>
      ) : null}
      {inService && walk !== undefined && prefs.mode === 'bikes' && preferred > 0 && arrival?.probability !== undefined ? (
        <Txt size={15} weight="semibold" color={chanceColor(theme, chanceOf(arrival.probability))} lineHeight={20} layout={{ marginBottom: 12 }}>
          {verdictLine({ walk: walk, probability: arrival.probability, chance: chanceOf(arrival.probability) })}
        </Txt>
      ) : inService && prefs.mode === 'bikes' && prefs.bikeType !== 'any' && preferred === 0 ? (
        <Txt size={15} weight="semibold" tone="text2" layout={{ marginBottom: 12 }}>
          {`No ${typeWord(prefs.bikeType, 2)} here right now.`}
        </Txt>
      ) : null}
      {live === undefined ? <Empty title="No live counts for this station right now." /> : <Counts live={live} capacity={info.capacity} inService={inService} />}
      <GroupHead title="Chance of a bike" />
      <Card layout={{ gap: 2 }}>
        {predictions.rows === undefined ? (
          <Txt size={14} tone="text2" layout={{ paddingVertical: 8 }}>
            {predictions.error ? 'Predictions are not available right now.' : 'Loading predictions'}
          </Txt>
        ) : (
          predictions.rows.map((row) => <PredictionRow key={row.offset} offset={row.offset} at={row.at} probability={row.probability} />)
        )}
      </Card>
      <Txt size={12.5} tone="text3" layout={{ marginTop: 8 }} lineHeight={17}>
        {'Predictions from the Bicing service, for any bike at this station.'}
      </Txt>
    </Screen>
  )
}

function Counts({ live, capacity, inService }: { live: StationLive; capacity: number; inService: boolean }) {
  const theme = useTheme()
  return (
    <View layout={{ gap: 10 }}>
      <View layout={{ flexDirection: 'row', gap: 10 }}>
        <BigCount icon="bike" label="Mechanical" value={live.mechanical} color={countColor(theme, live.mechanical, inService)} />
        <BigCount icon="bolt" label="Electric" value={live.electric} color={countColor(theme, live.electric, inService)} />
      </View>
      <View layout={{ flexDirection: 'row', gap: 10 }}>
        <BigCount icon="dock" label="Free docks" value={live.docks} color={countColor(theme, live.docks, inService)} />
        <BigCount icon="lock" label="Out of use" value={live.disabledBikes} detail={live.disabledDocks > 0 ? `+${counted(live.disabledDocks, 'dock')}` : undefined} color={theme.outline} />
      </View>
      {capacity > 0 ? (
        <Txt size={12.5} tone="text3">
          {`${counted(capacity, 'dock')} in all`}
        </Txt>
      ) : null}
    </View>
  )
}

function BigCount({ icon, label, value, detail, color }: { icon: IconName; label: string; value: number; detail?: string; color: string }) {
  const theme = useTheme()
  return (
    <View layout={{ flex: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 4 }} style={{ background: theme.surface, cornerRadius: radius.card, cornerCurve: 'continuous' }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View layout={{ width: 8, height: 8 }} style={{ background: color, cornerRadius: 4 }} />
        <Icon name={icon} size={16} color={theme.text2} />
        <Txt size={13} weight="medium" tone="text2" lines={1} layout={{ flexShrink: 1 }}>
          {label}
        </Txt>
      </View>
      <View layout={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
        <Txt size={34} serif lines={1}>
          {String(value)}
        </Txt>
        {detail !== undefined ? (
          <Txt size={12.5} tone="text3" lines={1} layout={{ marginBottom: 7 }}>
            {detail}
          </Txt>
        ) : null}
      </View>
    </View>
  )
}

const LIKELIHOOD_WORDS: Record<Likelihood, string> = { low: 'Low', medium: 'Medium', high: 'High' }

function PredictionRow({ offset, at, probability }: { offset: number; at: number; probability: number | undefined }) {
  const theme = useTheme()
  const level = probability === undefined ? undefined : likelihood(probability)
  const color = level === 'high' ? theme.good : level === 'medium' ? theme.warn : level === 'low' ? theme.bad : theme.outline
  return (
    <View layout={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Txt size={15} weight="semibold" lines={1} layout={{ width: 64 }}>
        {`+${offset} min`}
      </Txt>
      <Txt size={13.5} tone="text2" lines={1} layout={{ flex: 1 }}>
        {clock(at)}
      </Txt>
      <View layout={{ width: 8, height: 8 }} style={{ background: color, cornerRadius: 4 }} />
      <Txt size={15} weight="semibold" lines={1} layout={{ minWidth: 64 }} align="end">
        {level === undefined || probability === undefined ? 'No data' : `${LIKELIHOOD_WORDS[level]} · ${forecastPercent(probability)}\u00a0%`}
      </Txt>
    </View>
  )
}

export const screens: ScreenMap = { Station: { component: StationScreen, options: HALF_SHEET } }
