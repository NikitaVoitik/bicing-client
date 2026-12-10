import { useEffect, useState } from 'react'
import { View } from 'nitro-ui-renderer'
import { refreshRides, useRides } from '../../data/account'
import { ago, clock, day, duration } from '../../lib/format'
import { Empty, Group, GroupRow, StatusRow } from '../../ui/Basics'
import { Screen } from '../../ui/Screen'

/** This month's rides, newest first. */
export function RidesScreen() {
  const rides = useRides()
  const [now] = useState(() => Date.now())
  useEffect(() => {
    void refreshRides()
  }, [])
  const trips = rides.trips
  return (
    <Screen title="Rides" subtitle="This month">
      {rides.error !== undefined ? <StatusRow text={rides.fetchedAt !== undefined ? `${rides.error} · from ${ago(rides.fetchedAt, now)}` : rides.error} tone="bad" /> : null}
      {trips === undefined ? (
        rides.loading ? <StatusRow text="Loading rides" spinning /> : null
      ) : trips.length === 0 ? (
        <Empty title="No rides this month." />
      ) : (
        <View layout={{ marginTop: 8 }}>
          <Group>
            {trips.map((trip, index) => {
              const when = trip.startedAt !== undefined ? `${day(trip.startedAt, now)}, ${clock(trip.startedAt)}` : 'Ride'
              const path = [trip.fromStation, trip.toStation].filter((part) => part !== undefined).join(' to ')
              const route = [path === '' ? undefined : path, trip.price !== undefined && trip.price > 0 ? `€${trip.price.toFixed(2)}` : undefined].filter((part) => part !== undefined).join(' · ')
              return <GroupRow key={trip.id} title={when} subtitle={route !== '' ? route : undefined} value={trip.durationSeconds !== undefined ? duration(trip.durationSeconds) : trip.open ? 'Open' : undefined} last={index === trips.length - 1} />
            })}
          </Group>
        </View>
      )}
    </Screen>
  )
}
