import { Image, type ImageProps } from 'nitro-ui-renderer'
import type { ImageLoader } from 'nitro-ui-renderer/hybrids'
import { useTheme } from '../theme'
import bike from '../assets/icons/bike.svg'
import bolt from '../assets/icons/bolt.svg'
import check from '../assets/icons/check.svg'
import chevronDown from '../assets/icons/chevron-down.svg'
import chevronLeft from '../assets/icons/chevron-left.svg'
import chevronRight from '../assets/icons/chevron-right.svg'
import close from '../assets/icons/close.svg'
import dock from '../assets/icons/dock.svg'
import history from '../assets/icons/history.svg'
import info from '../assets/icons/info.svg'
import locate from '../assets/icons/locate.svg'
import lock from '../assets/icons/lock.svg'
import logout from '../assets/icons/logout.svg'
import map from '../assets/icons/map.svg'
import minus from '../assets/icons/minus.svg'
import plus from '../assets/icons/plus.svg'
import refresh from '../assets/icons/refresh.svg'
import scan from '../assets/icons/scan.svg'
import spinner from '../assets/icons/spinner.svg'
import star from '../assets/icons/star.svg'
import torch from '../assets/icons/torch.svg'
import starFilled from '../assets/icons/star-filled.svg'
import user from '../assets/icons/user.svg'
import walk from '../assets/icons/walk.svg'
import bikeBold from '../assets/icons/bold/bike.svg'
import boltBold from '../assets/icons/bold/bolt.svg'
import checkBold from '../assets/icons/bold/check.svg'
import chevronDownBold from '../assets/icons/bold/chevron-down.svg'
import chevronLeftBold from '../assets/icons/bold/chevron-left.svg'
import chevronRightBold from '../assets/icons/bold/chevron-right.svg'
import closeBold from '../assets/icons/bold/close.svg'
import dockBold from '../assets/icons/bold/dock.svg'
import historyBold from '../assets/icons/bold/history.svg'
import infoBold from '../assets/icons/bold/info.svg'
import locateBold from '../assets/icons/bold/locate.svg'
import lockBold from '../assets/icons/bold/lock.svg'
import logoutBold from '../assets/icons/bold/logout.svg'
import mapBold from '../assets/icons/bold/map.svg'
import minusBold from '../assets/icons/bold/minus.svg'
import plusBold from '../assets/icons/bold/plus.svg'
import refreshBold from '../assets/icons/bold/refresh.svg'
import scanBold from '../assets/icons/bold/scan.svg'
import spinnerBold from '../assets/icons/bold/spinner.svg'
import starBold from '../assets/icons/bold/star.svg'
import torchBold from '../assets/icons/bold/torch.svg'
import starFilledBold from '../assets/icons/bold/star-filled.svg'
import userBold from '../assets/icons/bold/user.svg'
import walkBold from '../assets/icons/bold/walk.svg'

/** Stroke 1.7: drawn at 20 or larger. */
const regular = {
  bike, bolt, check, 'chevron-down': chevronDown, 'chevron-left': chevronLeft, 'chevron-right': chevronRight, close, dock, history, info, locate, lock,
  logout, map, minus, plus, refresh, scan, spinner, star, 'star-filled': starFilled, torch, user, walk,
}

export type IconName = keyof typeof regular

/** Stroke 2.2: drawn at 18 or smaller, or on a filled control. */
const bold: Record<IconName, ImageLoader> = {
  bike: bikeBold, bolt: boltBold, check: checkBold, 'chevron-down': chevronDownBold, 'chevron-left': chevronLeftBold, 'chevron-right': chevronRightBold,
  close: closeBold, dock: dockBold, history: historyBold, info: infoBold, locate: locateBold, lock: lockBold, logout: logoutBold, map: mapBold, minus: minusBold,
  plus: plusBold, refresh: refreshBold, scan: scanBold, spinner: spinnerBold, star: starBold, 'star-filled': starFilledBold, torch: torchBold, user: userBold,
  walk: walkBold,
}

/**
 * A line icon tinted at run time. Nitro cannot change a stroke width, so there are two files per icon:
 * the bold one is picked at 18 pt and under, or when `bold` says the icon sits on a filled control.
 */
export function Icon({ name, size = 20, color, bold: forceBold, layout }: { name: IconName; size?: number; color?: string; bold?: boolean; layout?: ImageProps['layout'] }) {
  const theme = useTheme()
  const useBold = forceBold ?? size <= 18
  return <Image image={useBold ? bold[name] : regular[name]} resizeMode="contain" layout={{ width: size, height: size, ...layout }} style={{ tintColor: color ?? theme.text }} />
}
