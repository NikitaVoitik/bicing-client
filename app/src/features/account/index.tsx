import { SHEET, type ScreenMap } from '../../nav'
import { LoginScreen } from './LoginScreen'
import { RidesScreen } from './RidesScreen'

export { AccountTab } from './AccountTab'

export const screens: ScreenMap = {
  Login: { component: LoginScreen, options: SHEET },
  Rides: { component: RidesScreen },
}
