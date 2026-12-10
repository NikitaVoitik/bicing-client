import { useEffect, useState } from 'react'
import { View } from 'nitro-ui-renderer'
import { logout, useSession, useSessionExpired } from '../../api/session'
import { IS_DEV } from '../../config'
import { clearAccountData, refreshAccount, useAccount } from '../../data/account'
import { setPrefs, usePrefs, type BikeType, type LaunchView, type WalkLimit } from '../../data/prefs'
import { clearReservation, useReservation } from '../../data/reservation'
import { FIRST_TRIP_KEY } from '../../data/ride'
import { ago, day } from '../../lib/format'
import { kv } from '../../lib/storage'
import { useNav } from '../../nav'
import { useTabVisible } from '../../shell/Main'
import { setAppearancePref, useAppearancePref, type AppearancePref } from '../../theme'
import { Button, Empty, Group, GroupHead, GroupRow, Segmented, StatusRow } from '../../ui/Basics'
import { Screen } from '../../ui/Screen'
import { toast } from '../../ui/Toast'
import { Txt } from '../../ui/Txt'

/** Words for the status codes SMOU and PBSC send; anything else is shown as sent, in lower case. */
function statusWord(status: string): string {
  const known: Record<string, string> = { ACTIVE: 'Active', ACTIVATED: 'Active', INACTIVE: 'Inactive', SUSPENDED: 'Suspended', PENDING: 'Pending', EXPIRED: 'Expired', CANCELLED: 'Cancelled', LINKED: 'Linked' }
  if (status === '') return ''
  return known[status.toUpperCase()] ?? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase().replace(/_/g, ' ')
}

/** Default view, bike type and walking limit: kept in MMKV, read by the map, its sheet and Reserve. */
function MapSettings() {
  const prefs = usePrefs()
  return (
    <>
      <GroupHead title="Open the app on" />
      <Segmented<LaunchView>
        options={[
          { value: 'map', label: 'Map' },
          { value: 'bestbet', label: 'Best bet' },
          { value: 'nearest', label: 'Nearest' },
        ]}
        value={prefs.launchView}
        onChange={(launchView) => setPrefs({ launchView: launchView })}
      />
      <GroupHead title="Bike type" />
      <Segmented<BikeType>
        options={[
          { value: 'any', label: 'Any' },
          { value: 'ebike', label: 'E-bike' },
          { value: 'mechanical', label: 'Mechanical' },
        ]}
        value={prefs.bikeType}
        onChange={(bikeType) => setPrefs({ bikeType: bikeType })}
      />
      <Txt size={12.5} tone="text3" lineHeight={17} layout={{ marginTop: 6 }}>
        {prefs.bikeType === 'any' ? 'The number in each ring counts every bike. Reserve takes an e-bike when there is one.' : `The number in each ring, Best bet and Reserve count ${prefs.bikeType === 'ebike' ? 'e-bikes' : 'mechanical bikes'} only.`}
      </Txt>
      <GroupHead title="Best bet walks up to" />
      <Segmented<WalkLimit>
        options={[
          { value: 5, label: '5 min' },
          { value: 10, label: '10 min' },
          { value: 15, label: '15 min' },
        ]}
        value={prefs.walkLimit}
        onChange={(walkLimit) => setPrefs({ walkLimit: walkLimit })}
      />
    </>
  )
}

export function AccountTab() {
  const session = useSession()
  const expired = useSessionExpired()
  const nav = useNav()
  const pref = useAppearancePref()
  const appearance = (
    <>
      <MapSettings />
      <GroupHead title="Appearance" />
      <Segmented<AppearancePref>
        options={[
          { value: 'auto', label: 'Auto' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        value={pref}
        onChange={setAppearancePref}
      />
    </>
  )

  if (session === undefined) {
    return (
      <Screen title="Account" large tabbed>
        <Empty title={expired ? 'Your session ended.' : 'Not logged in.'} body={expired ? 'Log in again to see your plan and rides.' : 'Log in with your SMOU account to see your Bicing plan, your rides and a ride in progress.'} action={<Button label="Log in" onPress={() => nav.push('Login')} />} />
        {appearance}
      </Screen>
    )
  }
  return <SignedIn email={session.email} appearance={appearance} />
}

function SignedIn({ email, appearance }: { email: string; appearance: React.ReactNode }) {
  const account = useAccount()
  const nav = useNav()
  const visible = useTabVisible('Account')
  const [now, setNow] = useState(() => Date.now())
  const [firstTrip, setFirstTrip] = useState<string | undefined>(undefined)
  useEffect(() => {
    if (visible === false) return
    setNow(Date.now())
    setFirstTrip(IS_DEV ? kv.getString(FIRST_TRIP_KEY) : undefined)
    void refreshAccount()
  }, [visible])

  const info = account.info
  const reservation = useReservation()
  const strikes = reservation.strikes
  const profile = account.profile

  const signOut = async (): Promise<void> => {
    clearAccountData()
    clearReservation()
    await logout()
    toast('Logged out')
  }

  return (
    <Screen title="Account" large tabbed subtitle={email}>
      {account.error !== undefined ? <StatusRow text={account.fetchedAt !== undefined ? `${account.error} · from ${ago(account.fetchedAt, now)}` : account.error} tone="bad" /> : account.loading && info === undefined ? <StatusRow text="Loading your account" spinning /> : null}
      <GroupHead title="Bicing" top={8} />
      <Group>
        <GroupRow title="Plan" value={info?.planName || '–'} />
        <GroupRow title="Status" value={statusWord(info?.status ?? '') || '–'} />
        {info?.endTime !== undefined ? <GroupRow title="Valid until" value={day(info.endTime, now)} /> : null}
        {info?.autoRenew !== undefined ? <GroupRow title="Renews automatically" value={info.autoRenew ? 'Yes' : 'No'} /> : null}
        <GroupRow title="Rides this month" onPress={() => nav.push('Rides')} last />
      </Group>
      <GroupHead title="Reservations" />
      <Group>
        <GroupRow title="Reserving" value={profile?.canReserve === false ? 'Not allowed' : profile?.canReserve === true ? 'Allowed' : '–'} />
        {profile?.canRentElectrical === false ? <GroupRow title="E-bikes" value="Not in your plan" /> : null}
        <GroupRow title="Strikes" value={strikes !== undefined ? String(strikes.count) : '–'} subtitle={strikes !== undefined ? `As Bicing counted on ${day(strikes.at, now)}. A reservation that runs out unused adds one.` : 'Bicing sends the count with each reservation. A reservation that runs out unused adds one.'} last />
      </Group>
      {account.subscriptions !== undefined && account.subscriptions.length > 0 ? (
        <>
          <GroupHead title="Subscriptions" />
          <Group>
            {account.subscriptions.map((sub, index, all) => (
              <GroupRow
                key={sub.id}
                title={sub.planName || sub.type || 'Subscription'}
                subtitle={[statusWord(sub.status), sub.endTime !== undefined ? `until ${day(sub.endTime, now)}` : undefined, sub.maxBikes !== undefined ? `${sub.maxBikes} bike${sub.maxBikes === 1 ? '' : 's'} at a time` : undefined].filter((part) => part !== undefined && part !== '').join(' · ')}
                last={index === all.length - 1}
              />
            ))}
          </Group>
        </>
      ) : null}
      {account.keys !== undefined && account.keys.length > 0 ? (
        <>
          <GroupHead title="Cards and keys" />
          <Group>
            {account.keys.map((key, index, all) => (
              <GroupRow key={key.id} title={key.type === '' ? 'Key' : statusWord(key.type)} value={statusWord(key.status)} last={index === all.length - 1} />
            ))}
          </Group>
        </>
      ) : null}
      {appearance}
      {firstTrip !== undefined ? (
        <>
          <GroupHead title="First trip seen (development)" />
          <View layout={{ paddingVertical: 4 }}>
            <Txt size={12} tone="text2">
              {firstTrip}
            </Txt>
          </View>
        </>
      ) : null}
      <Button label="Log out" kind="danger" icon="logout" onPress={() => void signOut()} layout={{ marginTop: 24 }} />
    </Screen>
  )
}
