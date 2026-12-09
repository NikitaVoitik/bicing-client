import { useSyncExternalStore } from 'react'
import { Appearance, useColorScheme, type FontAsset } from 'nitro-ui-renderer'
import figtreeRegular from './assets/fonts/Figtree-Regular.ttf'
import figtreeMedium from './assets/fonts/Figtree-Medium.ttf'
import figtreeSemiBold from './assets/fonts/Figtree-SemiBold.ttf'
import figtreeBold from './assets/fonts/Figtree-Bold.ttf'
import fraunces72 from './assets/fonts/Fraunces72-Regular.ttf'
import fraunces72Italic from './assets/fonts/Fraunces72-Italic.ttf'
import fraunces24 from './assets/fonts/Fraunces24-Regular.ttf'
import fraunces24Italic from './assets/fonts/Fraunces24-Italic.ttf'
import { kv } from './lib/storage'

export type Weight = 'regular' | 'medium' | 'semibold' | 'bold'

/** Figtree: every word and every number that is not a title or a hero figure. Its digits are tabular. */
export const fonts: Record<Weight, FontAsset> = {
  regular: figtreeRegular,
  medium: figtreeMedium,
  semibold: figtreeSemiBold,
  bold: figtreeBold,
}

/** Fraunces has two optical cuts: the 72 cut from 28 pt up, the 24 cut below. One weight. */
export function serifFont(size: number, italic = false): FontAsset {
  if (size >= 28) return italic ? fraunces72Italic : fraunces72
  return italic ? fraunces24Italic : fraunces24
}

export type Theme = {
  dark: boolean
  /** Kept from Ferro's token set; Bicing has no night palette and never sets it. */
  night?: boolean
  /** paper: screen, tab bar, sheets, footers */
  bg: string
  /** card: cards, grouped lists, inputs, chips, default tile */
  surface: string
  /** card2: segmented track, pressed row, soft pill on a surface card */
  raised: string
  sunken: string
  line: string
  lineStrong: string
  /** Checkbox ring, toggle off border, today's ring in a day strip. */
  outline: string
  text: string
  text2: string
  /** Only on bg and surface. On a tint or raised use text2. */
  text3: string
  accent: string
  accentText: string
  onAccent: string
  /** The empty part of progress tracks. */
  accentSoft: string
  protein: string
  carbs: string
  fat: string
  water: string
  good: string
  warn: string
  /** Fills and rings only. Text uses badText. */
  bad: string
  gold: string
  proteinText: string
  carbsText: string
  fatText: string
  waterText: string
  goodText: string
  warnText: string
  badText: string
  /** The meal name in "Add to Snacks" and nothing else. */
  pickText: string
  goldText: string
  /** Disabled button: fill, 1 px border and label. Never dim a whole button with opacity. */
  disabledBg: string
  disabledLine: string
  disabledText: string
  /** Segmented control: the track and the selected segment. */
  control: string
  controlActive: string
  scrim: string
  /** Energy hero, estimate card. */
  peach: string
  /** Warm tile, flagged stepper. */
  peach2: string
  peachInk: string
  peachMuted: string
  peachLine: string
  peachTrack: string
  flagLine: string
  /** Coach nudge, weight card, applied card, shopping card. */
  sage: string
  /** Muscle chip. */
  sage2: string
  /** Water card, drink tiles, cool tile. */
  blue: string
  lime: string
  onLime: string
  badgeBg: string
  badgeText: string
  bubble: string
  onBubble: string
  toggleOn: string
  toggleKnobOn: string
  /** The Erase button fill only. */
  destructive: string
  onDestructive: string
}

export const lightTheme: Theme = {
  dark: false,
  bg: '#FAF9F6',
  surface: '#F0EFEA',
  raised: '#E6E4DD',
  sunken: '#E6E4DD',
  line: '#E2E0D8',
  lineStrong: '#CBC8BE',
  outline: '#7A7870',
  text: '#1B1B1A',
  text2: '#5C5B56',
  text3: '#67665F',
  accent: '#C8201E',
  accentText: '#B01A18',
  onAccent: '#FFFFFF',
  accentSoft: '#C8201E1F',
  protein: '#1B1B1A',
  carbs: '#1B1B1A',
  fat: '#1B1B1A',
  water: '#2F7FB5',
  good: '#2E8A47',
  warn: '#C98A0B',
  bad: '#D23A2A',
  gold: '#E08A1E',
  proteinText: '#1B1B1A',
  carbsText: '#1B1B1A',
  fatText: '#1B1B1A',
  waterText: '#1F6496',
  goodText: '#23703A',
  warnText: '#8A5A00',
  badText: '#A82A1C',
  pickText: '#A82A1C',
  goldText: '#8F4A10',
  disabledBg: '#E6E4DD',
  disabledLine: '#E2E0D8',
  disabledText: '#5C5B56',
  control: '#E6E4DD',
  controlActive: '#FFFFFF',
  scrim: '#00000066',
  peach: '#FFE1D6',
  peach2: '#FFEDE6',
  peachInk: '#1B1B1A',
  peachMuted: '#6E5243',
  peachLine: '#78402833',
  peachTrack: '#5C3A3329',
  flagLine: '#F0A56B',
  sage: '#E3EEDF',
  sage2: '#D2E3CC',
  blue: '#DCEAF3',
  lime: '#C8201E',
  onLime: '#FFFFFF',
  badgeBg: '#F8B48D',
  badgeText: '#8A2A0D',
  bubble: '#1B1B1A',
  onBubble: '#FAF9F6',
  toggleOn: '#C8201E',
  toggleKnobOn: '#FFFFFF',
  destructive: '#B8301F',
  onDestructive: '#FFFFFF',
}

export const darkTheme: Theme = {
  dark: true,
  bg: '#111111',
  surface: '#1B1B1C',
  raised: '#262627',
  sunken: '#0A0A0A',
  line: '#2A2A2B',
  lineStrong: '#3A3A3C',
  outline: '#77777A',
  text: '#F2F1EE',
  text2: '#A5A4A0',
  text3: '#8E8D89',
  accent: '#FF4D42',
  accentText: '#FF6F66',
  onAccent: '#140505',
  accentSoft: '#FF4D4229',
  protein: '#F2F1EE',
  carbs: '#F2F1EE',
  fat: '#F2F1EE',
  water: '#5AA9DD',
  good: '#4CC46C',
  warn: '#F2B84B',
  bad: '#FF5A47',
  gold: '#E8893F',
  proteinText: '#F2F1EE',
  carbsText: '#F2F1EE',
  fatText: '#F2F1EE',
  waterText: '#86C2EA',
  goodText: '#6FD58A',
  warnText: '#F2C063',
  badText: '#FF8370',
  pickText: '#FF8370',
  goldText: '#F2A65E',
  disabledBg: '#262627',
  disabledLine: '#2A2A2B',
  disabledText: '#8E8D89',
  control: '#262627',
  controlActive: '#3E3E40',
  scrim: '#000000A6',
  peach: '#3A221B',
  peach2: '#4A2B22',
  peachInk: '#F6DCCC',
  peachMuted: '#D3A996',
  peachLine: '#F6DCCC29',
  peachTrack: '#F6DCCC29',
  flagLine: '#F0A56B',
  sage: '#1F2A20',
  sage2: '#2A3A2B',
  blue: '#1A2A35',
  lime: '#FF4D42',
  onLime: '#140505',
  badgeBg: '#4A2418',
  badgeText: '#FFB08A',
  bubble: '#2A2A2B',
  onBubble: '#F2F1EE',
  toggleOn: '#FF4D42',
  toggleKnobOn: '#140505',
  destructive: '#FF5A47',
  onDestructive: '#140505',
}

export type AppearancePref = 'auto' | 'dark' | 'light'

const listeners = new Set<() => void>()
function initialPref(): AppearancePref {
  const stored = kv.getString('appearance')
  if (stored === 'auto' || stored === 'dark' || stored === 'light') return stored
  return 'auto'
}

let pref: AppearancePref = initialPref()
Appearance.setColorScheme(pref)

export function getAppearancePref(): AppearancePref {
  return pref
}

export function setAppearancePref(next: AppearancePref): void {
  pref = next
  kv.set('appearance', next)
  Appearance.setColorScheme(next)
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAppearancePref(): AppearancePref {
  return useSyncExternalStore(subscribe, getAppearancePref)
}

export function useTheme(): Theme {
  const scheme = useColorScheme()
  return scheme === 'dark' ? darkTheme : lightTheme
}

/**
 * `xs` is larger than `sm` on purpose: `sm` (8) is the checkbox, `xs` (12) the stepper and workout field.
 * md 14: 48 tile, input, pad key, week tile. lg 16: 58 tile, search field, tool and drink tiles, day tile.
 * button 18 · card 22 · hero 26 · sheet 28.
 */
export const radius = { sm: 8, xs: 12, md: 14, lg: 16, button: 18, card: 22, hero: 26, sheet: 28, pill: 999 } as const
/** Horizontal page gutter. */
export const gutter = 20
