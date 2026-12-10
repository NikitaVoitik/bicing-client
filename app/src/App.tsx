import { useEffect, useMemo, useRef, type ComponentType } from 'react'
import { createStackNavigator, NavigationContainer } from 'nitro-ui-navigation'
import { useSession, useSessionExpired } from './api/session'
import { clearAccountData } from './data/account'
import { getPrefs, setPrefs } from './data/prefs'
import { reservationUsed, useReservation } from './data/reservation'
import { syncRideWatch, useRide } from './data/ride'
import { refreshStations } from './data/stations'
import { AccountTab, screens as accountScreens } from './features/account'
import { FavouritesTab } from './features/favourites'
import { MapTab } from './features/map'
import { screens as stationScreens } from './features/station'
import { screens as unlockScreens } from './features/unlock'
import type { RouteName, Routes, ScreenDef, ScreenMap } from './nav'
import { Main, type TabDef } from './shell/Main'
import { setTab } from './shell/tabs'
import { toast } from './ui/Toast'

const Stack = createStackNavigator<Routes>()

const tabs: readonly TabDef[] = [
  { name: 'Map', label: 'Map', icon: 'map', component: MapTab },
  { name: 'Favourites', label: 'Favourites', icon: 'star', component: FavouritesTab },
  { name: 'Account', label: 'Account', icon: 'user', component: AccountTab },
]

function MainScreen() {
  return (
    <>
      <SessionEffects />
      <Main tabs={tabs} />
    </>
  )
}

const featureScreens: ScreenMap = { ...stationScreens, ...accountScreens, ...unlockScreens }

// Counts and positions from the cache are drawn at once; this brings them up to date.
void refreshStations()

/**
 * Ride polling follows the session; a session the server ended sends the owner to log in again. A ride switches the
 * map to docks (and back when it ends) and ends a held reservation; a reservation that ran out says so.
 */
function SessionEffects() {
  const session = useSession()
  const expired = useSessionExpired()
  const loggedIn = session !== undefined
  const wasExpired = useRef(expired)
  const riding = useRide().open !== undefined
  const wasRiding = useRef(riding)
  const held = useReservation().active
  const wasHeld = useRef(held)
  useEffect(() => {
    syncRideWatch()
  }, [loggedIn])
  useEffect(() => {
    if (riding && wasRiding.current === false) {
      reservationUsed()
      setPrefs({ mode: 'docks' })
    } else if (riding === false && wasRiding.current && getPrefs().mode === 'docks') setPrefs({ mode: 'bikes' })
    wasRiding.current = riding
  }, [riding])
  useEffect(() => {
    const before = wasHeld.current
    wasHeld.current = held
    if (before !== undefined && held === undefined && riding === false && before.expiresAt <= Date.now() + 1000) {
      toast('Your reservation ran out. Bicing may add a strike.', { tone: 'bad' })
    }
  }, [held])
  useEffect(() => {
    if (expired && wasExpired.current === false) {
      clearAccountData()
      setTab('Account')
      toast('Your session ended. Log in again.', { tone: 'bad' })
    }
    wasExpired.current = expired
  }, [expired])
  return null
}

export function App() {
  const entries = useMemo(() => Object.entries(featureScreens) as [RouteName, ScreenDef][], [])
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Main" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Main" component={MainScreen} />
        {entries.map(([name, def]) => (
          <Stack.Screen key={name} name={name} component={def.component as ComponentType<never> as typeof def.component} options={def.options ?? {}} />
        ))}
      </Stack.Navigator>
    </NavigationContainer>
  )
}
