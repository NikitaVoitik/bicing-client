import { useEffect, useState } from 'react'
import { View } from 'nitro-ui-renderer'
import { useRide } from '../../data/ride'
import { elapsed } from '../../lib/format'
import { gutter, radius, useTheme } from '../../theme'
import { Icon } from '../../ui/Icon'
import { Txt } from '../../ui/Txt'

/** The banner's height with its gap: what tab screens keep clear above the tab bar while a ride is open. */
export const RIDE_BANNER_SPACE = 60

/** Above the tab bar while a ride is open: the time since it started, ticking. */
export function RideBanner() {
  const ride = useRide()
  const theme = useTheme()
  const [now, setNow] = useState(() => Date.now())
  const open = ride.open
  useEffect(() => {
    if (open === undefined) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [open])
  if (open === undefined) return null
  const bike = open.bikeNumber !== undefined ? `${open.bikeType === 'mechanical' ? 'Bike' : 'E-bike'} ${open.bikeNumber}` : undefined
  const from = [bike, open.fromStation !== undefined ? `from ${open.fromStation}` : undefined].filter((part) => part !== undefined).join(' · ') || undefined
  return (
    <View layout={{ marginHorizontal: gutter, marginBottom: 8, minHeight: 52, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }} style={{ background: theme.accent, cornerRadius: radius.card, cornerCurve: 'continuous' }}>
      <Icon name="bike" size={22} color={theme.onAccent} />
      <View layout={{ flex: 1 }}>
        <Txt size={15} weight="semibold" color={theme.onAccent} lines={1}>
          {'Ride in progress'}
        </Txt>
        {from !== undefined ? (
          <Txt size={12.5} color={theme.onAccent} lines={1} style={{ opacity: 0.85 }}>
            {from}
          </Txt>
        ) : null}
      </View>
      {open.startedAt !== undefined ? (
        <Txt size={22} serif color={theme.onAccent} lines={1}>
          {elapsed((now - open.startedAt) / 1000)}
        </Txt>
      ) : null}
    </View>
  )
}
