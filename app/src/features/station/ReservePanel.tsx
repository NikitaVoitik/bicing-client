import { useEffect, useState } from 'react'
import { View } from 'nitro-ui-renderer'
import type { ReserveFailure, VehicleCategory } from '../../api/pbsc'
import { useSession } from '../../api/session'
import { refreshAccount, useAccount } from '../../data/account'
import { useLocation } from '../../data/location'
import { useArrivalPredictions } from '../../data/predictions'
import { usePrefs } from '../../data/prefs'
import { categoryWord, otherCategory, rankBestBet, reservePlan, type Ranked } from '../../data/ranking'
import { dismissFailure, markNoteSeen, reserve, useReservation } from '../../data/reservation'
import { useRide } from '../../data/ride'
import { getStations, useStations, type StationInfo, type StationLive } from '../../data/stations'
import { clock, elapsed, stationName } from '../../lib/format'
import { useNav } from '../../nav'
import { radius, useTheme } from '../../theme'
import { Button } from '../../ui/Basics'
import { Icon } from '../../ui/Icon'
import { Pressable } from '../../ui/Pressable'
import { toast } from '../../ui/Toast'
import { Txt } from '../../ui/Txt'

/** Best bet looks this far for "Reserve at the next station" after a refusal, whatever the owner's walking limit. */
const NEXT_BEST_WALK = 20

function article(category: VehicleCategory): string {
  return category === 'ELECTRICAL_BIKE' ? 'an e-bike' : 'a mechanical bike'
}

/**
 * Reserve, the station sheet's primary action, with every state around it: logged out, not allowed, nothing of the
 * owner's type here, the "can't be cancelled" note, under way, held (with the countdown), and refused (with one-tap
 * ways on). `onMove` opens another station's sheet (after reserving there).
 */
export function ReservePanel({ info, live, onMove }: { info: StationInfo; live: StationLive | undefined; onMove: (id: string) => void }) {
  const theme = useTheme()
  const nav = useNav()
  const session = useSession()
  const account = useAccount()
  const reservation = useReservation()
  const ride = useRide()
  const prefs = usePrefs()
  const [now, setNow] = useState(() => Date.now())

  // The profile says whether this account may reserve; it comes with the account and is refreshed at most once a minute.
  useEffect(() => {
    if (session !== undefined) void refreshAccount()
  }, [session !== undefined])

  const held = reservation.active
  useEffect(() => {
    if (held === undefined) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [held])

  if (session === undefined) return <Button label="Log in to reserve" icon="lock" onPress={() => nav.push('Login')} />

  const profile = account.profile
  const canRentElectrical = profile?.canRentElectrical !== false
  const plan = reservePlan(live, prefs.bikeType, canRentElectrical)
  const pending = reservation.pending
  const failure = reservation.failure?.stationId === info.id ? reservation.failure : undefined

  const go = async (stationId: string, category: VehicleCategory): Promise<void> => {
    markNoteSeen()
    const result = await reserve(stationId, category)
    if (result.ok) toast(`Reserved ${article(category)}. Unlock it before the time runs out.`, { tone: 'good' })
  }

  // A held bike, here or elsewhere: no second reservation.
  if (held !== undefined && held.expiresAt > now) {
    const left = elapsed((held.expiresAt - now) / 1000)
    if (held.stationId === info.id) {
      return (
        <Notice tone="good" icon={held.category === 'ELECTRICAL_BIKE' ? 'bolt' : 'bike'} title={`Reserved: ${categoryWord(held.category)} · ${left} left`} body={`Held until ${clock(held.expiresAt)}. Unlock it here before then. It can't be cancelled; if it runs out, Bicing adds a strike.`} />
      )
    }
    return (
      <View layout={{ gap: 8 }}>
        <Button label="Reserve" icon="lock" disabled onPress={() => undefined} />
        <Caption text={`You already have ${article(held.category)} held at ${heldName(held.stationId)} (${left} left). Bicing allows one at a time.`} />
      </View>
    )
  }

  if (ride.open !== undefined) {
    return (
      <View layout={{ gap: 8 }}>
        <Button label="Reserve" icon="lock" disabled onPress={() => undefined} />
        <Caption text="A ride is in progress." />
      </View>
    )
  }

  if (profile?.canReserve === false) {
    return (
      <View layout={{ gap: 8 }}>
        <Button label="Reserve" icon="lock" disabled onPress={() => undefined} />
        <Caption text="Bicing doesn't allow this account to reserve bikes right now." />
      </View>
    )
  }

  if (live === undefined || live.status !== 'IN_SERVICE') {
    return (
      <View layout={{ gap: 8 }}>
        <Button label="Reserve" icon="lock" disabled onPress={() => undefined} />
        <Caption text={live === undefined ? 'No live counts for this station right now.' : 'This station is out of service.'} />
      </View>
    )
  }

  if (failure !== undefined) {
    return <FailureCard station={info} live={live} category={failure.category} error={failure.error} canRentElectrical={canRentElectrical} busy={pending !== undefined} onRetry={(category) => void go(info.id, category)} onElsewhere={(row, category) => void go(row.id, category).then(() => onMove(row.id))} />
  }

  if (plan.ok === false) {
    const why = plan.reason === 'noElectric' ? "Your Bicing plan doesn't include e-bikes." : `No ${prefs.bikeType === 'ebike' ? 'e-bikes' : prefs.bikeType === 'mechanical' ? 'mechanical bikes' : 'bikes'} here right now.`
    return (
      <View layout={{ gap: 8 }}>
        <Button label="Reserve" icon="lock" disabled onPress={() => undefined} />
        <Caption text={why} />
      </View>
    )
  }

  const busy = pending?.stationId === info.id
  const strikes = reservation.strikes
  const strikeWords = strikes !== undefined && strikes.count > 0 ? ` You have ${strikes.count} ${strikes.count === 1 ? 'strike' : 'strikes'}.` : ''
  return (
    <View layout={{ gap: 8 }}>
      {reservation.noteSeen === false ? (
        <Caption text={`Can't be cancelled. If it runs out, Bicing adds a strike.${strikeWords}`} strong />
      ) : null}
      <Button label={busy ? 'Reserving…' : `Reserve ${article(plan.category)}`} icon={plan.category === 'ELECTRICAL_BIKE' ? 'bolt' : 'lock'} disabled={pending !== undefined} onPress={() => void go(info.id, plan.category)} />
      {reservation.noteSeen ? <Caption text={`Holds it for about 5 min. Can't be cancelled.${strikeWords}`} /> : null}
    </View>
  )
}

function heldName(stationId: string): string {
  const info = getStations().info.get(stationId)
  return info !== undefined ? stationName(info.name) : `station ${stationId}`
}

function Caption({ text, strong = false }: { text: string; strong?: boolean }) {
  return (
    <Txt size={13} weight={strong ? 'semibold' : 'regular'} tone={strong ? 'text' : 'text2'} lineHeight={18} align="center">
      {text}
    </Txt>
  )
}

function Notice({ tone, icon, title, body }: { tone: 'good' | 'bad'; icon: 'bolt' | 'bike' | 'info'; title: string; body: string }) {
  const theme = useTheme()
  const color = tone === 'good' ? theme.goodText : theme.badText
  return (
    <View layout={{ paddingHorizontal: 16, paddingVertical: 14, gap: 6, borderWidth: 1.5 }} style={{ background: theme.surface, borderColor: tone === 'good' ? theme.good : theme.bad, cornerRadius: radius.card, cornerCurve: 'continuous' }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name={icon} size={18} color={color} />
        <Txt size={16} weight="semibold" color={color} lines={2} layout={{ flex: 1 }}>
          {title}
        </Txt>
      </View>
      <Txt size={14} tone="text2" lineHeight={19}>
        {body}
      </Txt>
    </View>
  )
}

/** What went wrong, in words, and whether the reservation may still have been made. */
export function failureWords(error: ReserveFailure): { title: string; body: string } {
  if (error.kind === 'aborted') return { title: 'Bicing refused the reservation.', body: 'No reason given; this usually means the bike was just taken.' }
  if (error.kind === 'network') {
    if (error.timedOut) return { title: 'No answer from Bicing.', body: 'The reservation may still have gone through. Check the SMOU app before you try again.' }
    return { title: "Couldn't reach Bicing.", body: 'Nothing was reserved. Check your connection and try again.' }
  }
  if (error.status === 401) return { title: 'Your session ended.', body: 'Log in again to reserve.' }
  return { title: `Bicing said no (HTTP ${error.status}).`, body: error.message !== '' && error.message !== `HTTP ${error.status}` ? error.message : 'Nothing was reserved.' }
}

function FailureCard({ station, live, category, error, canRentElectrical, busy, onRetry, onElsewhere }: { station: StationInfo; live: StationLive; category: VehicleCategory; error: ReserveFailure; canRentElectrical: boolean; busy: boolean; onRetry: (category: VehicleCategory) => void; onElsewhere: (row: Ranked, category: VehicleCategory) => void }) {
  const theme = useTheme()
  const stations = useStations()
  const location = useLocation()
  const prefs = usePrefs()
  const predictions = useArrivalPredictions(Date.now(), true)
  const nav = useNav()
  const words = failureWords(error)
  // Only a refusal says the bike is gone: then the other type and the next station are offered. With no connection
  // they would fail the same way, and after a timeout the first reservation may stand.
  const refused = error.kind === 'aborted' || (error.kind === 'http' && error.status !== 401)
  const signedOut = error.kind === 'http' && error.status === 401
  const uncertain = error.kind === 'network' && error.timedOut
  const other = otherCategory(live, category, canRentElectrical)
  // The next best station: Best bet from where the owner is (or from this station), for the same choice of bike.
  const origin = location.position ?? station
  const next = rankBestBet({ info: stations.info, live: stations.live, origin: origin }, prefs.bikeType, predictions, NEXT_BEST_WALK, 1, station.id)[0]
  const nextPlan = next !== undefined ? reservePlan(next.live, prefs.bikeType, canRentElectrical) : undefined
  return (
    <View layout={{ gap: 8 }}>
      <View layout={{ paddingHorizontal: 14, paddingVertical: 12, gap: 4, borderWidth: 1.5 }} style={{ background: theme.surface, borderColor: theme.bad, cornerRadius: radius.card, cornerCurve: 'continuous' }}>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Txt size={16} weight="bold" color={theme.badText}>
            {'!'}
          </Txt>
          <Txt size={15.5} weight="semibold" color={theme.badText} lines={2} layout={{ flex: 1 }}>
            {words.title}
          </Txt>
          <Pressable onPress={dismissFailure} feedback={false} layout={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginVertical: -6, marginRight: -6 }}>
            <Icon name="close" size={16} color={theme.text2} />
          </Pressable>
        </View>
        <Txt size={13.5} tone="text2" lineHeight={18}>
          {`${words.body} You asked for ${article(category)}.`}
        </Txt>
      </View>
      {signedOut ? (
        <Button label="Log in again" icon="user" onPress={() => nav.push('Login')} />
      ) : (
        <Button label={busy ? 'Reserving…' : uncertain ? 'Try again anyway' : 'Try again'} kind={uncertain ? 'ghost' : 'primary'} icon="refresh" disabled={busy} onPress={() => onRetry(category)} />
      )}
      {refused && other !== undefined ? <Button label={`Reserve ${article(other)} instead`} kind="ghost" icon={other === 'ELECTRICAL_BIKE' ? 'bolt' : 'bike'} disabled={busy} onPress={() => onRetry(other)} layout={{ minHeight: 46 }} /> : null}
      {refused && next !== undefined && nextPlan?.ok === true ? (
        <Button label={`Reserve at ${stationName(next.info.name)} · ${next.walk} min`} kind="ghost" icon="walk" disabled={busy} onPress={() => onElsewhere(next, nextPlan.category)} layout={{ minHeight: 46 }} />
      ) : null}
    </View>
  )
}
