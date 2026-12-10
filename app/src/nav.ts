import type { ComponentType } from 'react'
import { useNavigation, type StackNavigationOptions, type StackNavigationProp } from 'nitro-ui-navigation'

/**
 * Every route in the app. Navigate with these names and params only. A feature registers its screens in its own
 * `features/<name>/index.tsx`.
 */
export type Routes = {
  Main: undefined
  /** One station: counts, predictions, favourite, directions. */
  Station: { id: string }
  /** The SMOU two-step login. */
  Login: undefined
  /** This month's rides. */
  Rides: undefined
  /** Scan a bike's QR code, or type its code, to unlock it. */
  Unlock: undefined
}

export type RouteName = keyof Routes
export type Nav = StackNavigationProp<Routes>

export function useNav(): Nav {
  return useNavigation<Nav>()
}

/** Props of a screen component registered for route `Name`. */
export type ScreenProps<Name extends RouteName> = { route: { params: Routes[Name] }; navigation: Nav }

export type ScreenDef = { component: ComponentType<any>; options?: StackNavigationOptions }
export type ScreenMap = Partial<Record<RouteName, ScreenDef>>

/** Sheet presentation for short leaf tasks. */
export const SHEET: StackNavigationOptions = { presentation: 'modal', sheetAllowedDetents: [1], sheetGrabberVisible: true, sheetCornerRadius: 28 }
/** A sheet that opens half way and can be pulled up (the station sheet over the map). */
export const HALF_SHEET: StackNavigationOptions = { presentation: 'modal', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true, sheetCornerRadius: 28 }

export type TabName = 'Map' | 'Favourites' | 'Account'
