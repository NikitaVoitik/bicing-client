import { RIDE_BANNER_SPACE } from '../features/ride/RideBanner'
import { useRide } from '../data/ride'
import { RESERVATION_BANNER_SPACE, useReservationBannerShown } from '../features/reservation/ReservationBanner'

/** The room the banners above the tab bar take (ride, reservation): what tab screens keep clear. */
export function useBannerSpace(): number {
  const ride = useRide().open !== undefined
  const reservation = useReservationBannerShown()
  return (ride ? RIDE_BANNER_SPACE : 0) + (reservation ? RESERVATION_BANNER_SPACE : 0)
}
