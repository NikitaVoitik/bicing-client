import { SHEET, type ScreenMap } from '../../nav'
import { UnlockScreen } from './UnlockScreen'

export const screens: ScreenMap = {
  Unlock: { component: UnlockScreen, options: SHEET },
}
