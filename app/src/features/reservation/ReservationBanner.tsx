import { useEffect, useState } from 'react'
import { View } from 'nitro-ui-renderer'
import { useReservation } from '../../data/reservation'
import { categoryWord } from '../../data/ranking'
import { useRide } from '../../data/ride'
import { useStations } from '../../data/stations'
import { clock, elapsed, stationName } from '../../lib/format'
import { gutter, radius, useTheme } from '../../theme'
import { Icon } from '../../ui/Icon'
import { Pressable } from '../../ui/Pressable'
import { Txt } from '../../ui/Txt'

/** The banner's height with its gap, as RIDE_BANNER_SPACE. */
export const RESERVATION_BANNER_SPACE = 60

/** Whether the reservation banner is up: a reservation is held and no ride has started. */
export function useReservationBannerShown(): boolean {
  const reservation = useReservation()
  const ride = useRide()
  return reservation.active !== undefined && ride.open === undefined
}

/**
 * Above the tab bar while a bike is held: the station, the bike type and the time left, ticking. The countdown runs
 * from the server's reservation time plus its TTL (see decodeReservation); nothing is polled. Tapping it opens the
 * station.
 */
export function ReservationBanner({ onOpen }: { onOpen: (stationId: string) => void }) {
  const theme = useTheme()
  const reservation = useReservation()
  const shown = useReservationBannerShown()
  const stations = useStations()
  const active = reservation.active
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (active === undefined || shown === false) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active, shown])
  if (active === undefined || shown === false) return null
  const left = Math.max(0, (active.expiresAt - now) / 1000)
  const info = stations.info.get(active.stationId)
  const name = info !== undefined ? stationName(info.name) : `Station ${active.stationId}`
  const urgent = left < 60
  return (
    <Pressable
      onPress={() => onOpen(active.stationId)}
      feedback={false}
      layout={{ marginHorizontal: gutter, marginBottom: 8, minHeight: 52, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}
      style={{ background: theme.text, cornerRadius: radius.card, cornerCurve: 'continuous' }}
    >
      <Icon name={active.category === 'ELECTRICAL_BIKE' ? 'bolt' : 'bike'} size={22} color={theme.bg} />
      <View layout={{ flex: 1 }}>
        <Txt size={15} weight="semibold" color={theme.bg} lines={1}>
          {`Reserved · ${categoryWord(active.category)}`}
        </Txt>
        <Txt size={12.5} color={theme.bg} lines={1} style={{ opacity: 0.8 }}>
          {`${name} · until ${clock(active.expiresAt)}`}
        </Txt>
      </View>
      <View layout={{ alignItems: 'flex-end' }}>
        <Txt size={22} serif color={urgent ? theme.gold : theme.bg} lines={1}>
          {elapsed(left)}
        </Txt>
        <Txt size={11} weight="semibold" color={theme.bg} lines={1} style={{ opacity: 0.75 }}>
          {'left'}
        </Txt>
      </View>
    </Pressable>
  )
}
