import { useEffect, useState } from 'react'
import { View } from 'nitro-ui-renderer'
import { useFavourites } from '../../data/favourites'
import { useLocation } from '../../data/location'
import { isInService, useLiveRefresh, useStations, type StationInfo, type StationLive } from '../../data/stations'
import { ago, distance, plural, stationName } from '../../lib/format'
import { metresBetween } from '../../lib/geo'
import { useNav } from '../../nav'
import { useTabVisible } from '../../shell/Main'
import { setTab } from '../../shell/tabs'
import { useTheme } from '../../theme'
import { Button, Card, Empty } from '../../ui/Basics'
import { Icon, type IconName } from '../../ui/Icon'
import { Screen } from '../../ui/Screen'
import { Txt } from '../../ui/Txt'
import { countColor } from '../map/pins'

/** The saved stations with their live counts: bikes or docks at a glance. */
export function FavouritesTab() {
  const ids = useFavourites()
  const stations = useStations()
  const location = useLocation()
  const visible = useTabVisible('Favourites')
  const nav = useNav()
  const [now, setNow] = useState(() => Date.now())
  useLiveRefresh(visible && ids.length > 0)
  useEffect(() => {
    if (visible === false) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [visible])

  const kicker = stations.error !== undefined ? stations.error : stations.liveAt > 0 && ids.length > 0 ? `Updated ${ago(stations.liveAt, now)}` : undefined

  return (
    <Screen title="Favourites" large tabbed subtitle={kicker}>
      {ids.length === 0 ? (
        <Empty title="No favourites yet." body="Open a station on the map and tap its star to keep it here." action={<Button label="Open the map" kind="ghost" icon="map" onPress={() => setTab('Map')} />} />
      ) : (
        <View layout={{ gap: 10 }}>
          {ids.map((id) => {
            const info = stations.info.get(id)
            if (info === undefined) return null
            const away = location.position !== undefined ? distance(metresBetween(location.position, info)) : undefined
            return <FavouriteCard key={id} info={info} live={stations.live.get(id)} away={away} onPress={() => nav.push('Station', { id: id })} />
          })}
        </View>
      )}
    </Screen>
  )
}

function FavouriteCard({ info, live, away, onPress }: { info: StationInfo; live: StationLive | undefined; away: string | undefined; onPress: () => void }) {
  const theme = useTheme()
  const inService = isInService(live)
  return (
    <Card onPress={onPress} layout={{ gap: 10 }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Txt size={16} weight="semibold" lines={2} layout={{ flex: 1 }}>
          {stationName(info.name)}
        </Txt>
        {away !== undefined ? (
          <Txt size={13} tone="text2" lines={1}>
            {away}
          </Txt>
        ) : null}
        <Icon name="chevron-right" size={16} color={theme.text2} />
      </View>
      {live === undefined ? (
        <Txt size={14} tone="text2">
          {'No live counts right now.'}
        </Txt>
      ) : inService === false ? (
        <Txt size={14} weight="semibold" tone="bad">
          {'Out of service'}
        </Txt>
      ) : (
        <View layout={{ flexDirection: 'row', gap: 8 }}>
          <Stat icon="bike" label="mech" value={live.mechanical} color={countColor(theme, live.mechanical, true)} />
          <Stat icon="bolt" label={plural(live.electric, 'e-bike')} value={live.electric} color={countColor(theme, live.electric, true)} />
          <Stat icon="dock" label={plural(live.docks, 'dock')} value={live.docks} color={countColor(theme, live.docks, true)} />
        </View>
      )}
    </Card>
  )
}

function Stat({ icon, label, value, color }: { icon: IconName; label: string; value: number; color: string }) {
  const theme = useTheme()
  return (
    <View layout={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View layout={{ width: 8, height: 8 }} style={{ background: color, cornerRadius: 4 }} />
      <Icon name={icon} size={16} color={theme.text2} />
      <Txt size={20} weight="semibold" lines={1}>
        {String(value)}
      </Txt>
      <Txt size={12.5} tone="text2" lines={1} layout={{ flexShrink: 1 }}>
        {label}
      </Txt>
    </View>
  )
}
