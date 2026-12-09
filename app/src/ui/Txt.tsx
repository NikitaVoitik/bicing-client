import { Text, type TextProps } from 'nitro-ui-renderer'
import { Platform } from 'nitro-ui-core'
import { fonts, serifFont, useTheme, type Theme, type Weight } from '../theme'
import { useTextScale } from '../lib/textScale'

type Tone = 'text' | 'text2' | 'text3' | 'accent' | 'onAccent' | 'good' | 'bad' | 'warn' | 'protein' | 'carbs' | 'fat' | 'water' | 'gold'

/** Text never uses a fill colour directly: the colour roles resolve to their text-safe versions (4.5:1 or more). */
function toneColor(theme: Theme, tone: Tone): string {
  if (tone === 'accent') return theme.accentText
  if (tone === 'protein') return theme.proteinText
  if (tone === 'carbs') return theme.carbsText
  if (tone === 'fat') return theme.fatText
  if (tone === 'water') return theme.waterText
  if (tone === 'good') return theme.goodText
  if (tone === 'warn') return theme.warnText
  if (tone === 'bad') return theme.badText
  if (tone === 'gold') return theme.goldText
  return theme[tone]
}

/** Fraunces from 34 pt, tab labels and number pad keys stop growing here. */
export const CAPPED_SCALE = 1.15

/** The size a piece of text is drawn at for text scale `scale`. */
export function scaledSize(size: number, scale: number, capped: boolean): number {
  return Math.round(size * (capped ? Math.min(scale, CAPPED_SCALE) : scale) * 2) / 2
}

/**
 * Android only. The layout engine sizes a box as round(right edge) - round(left edge), in pixels. Text is measured
 * to a whole number of pixels, so both edges have the same fraction and round the same way, except on an exact half
 * pixel: there float error decides each edge on its own and the box can come out one pixel narrower than its text,
 * which then loses its last letter or wraps ("Sca", "Supplement / s"). Half pixels are common at densities like
 * 2.625 (the 20 pt gutter is 52.5 px; centring halves an odd remainder). Moving the text box by a hundredth of a
 * point takes both edges off the half pixel. The margins cancel, so nothing else moves. iOS scales are whole
 * numbers and its text is not sized this way, so it is left alone.
 */
const NUDGE = 0.008

function nudged(layout: TextProps['layout']): TextProps['layout'] {
  const left = layout?.marginLeft ?? layout?.marginHorizontal ?? layout?.margin ?? 0
  const right = layout?.marginRight ?? layout?.marginHorizontal ?? layout?.margin ?? 0
  if (typeof left !== 'number' || typeof right !== 'number') return layout
  return { ...layout, marginLeft: left + NUDGE, marginRight: right - NUDGE }
}

export type TxtProps = {
  children: string | string[]
  size?: number
  weight?: Weight
  tone?: Tone
  /** Explicit colour, wins over tone. */
  color?: string
  /** Fraunces: titles, hero and stat numbers, timers, units, the quoted description. Never body text, buttons, rows or labels. */
  serif?: boolean
  /** With `serif`: the italic cut (units after numbers, "done.", the quote). */
  italic?: boolean
  /** Stop growing at 1.15 (tab labels, number pad keys). Fraunces from 34 pt is capped without asking. */
  capped?: boolean
  /** Maximum lines. 1 uses the fast single-line renderer on iOS. */
  lines?: number
  align?: TextProps['textAlign']
  lineHeight?: number
  layout?: TextProps['layout']
  style?: TextProps['style']
  gestureRecognizers?: TextProps['gestureRecognizers']
}

/** The only text primitive in the app: Figtree for words and numbers, Fraunces for titles and hero figures. */
export function Txt({ children, size = 16, weight = 'regular', tone = 'text', color, serif = false, italic = false, capped, lines, align, lineHeight, layout, style, gestureRecognizers }: TxtProps) {
  const theme = useTheme()
  // Sizes are written for the default text size and follow the owner's text-size setting from here.
  const scale = useTextScale()
  const isCapped = capped ?? (serif && size >= 34)
  const applied = isCapped ? Math.min(scale, CAPPED_SCALE) : scale
  const fontSize = Math.round(size * applied * 2) / 2
  const scaledLineHeight = lineHeight !== undefined ? Math.round(lineHeight * applied) : undefined
  // A text box with a stated width or height (a numeric column, a two-line caption) was sized for the default
  // text size; it grows with the text so values are not cut.
  if (applied !== 1 && layout !== undefined && (typeof layout.width === 'number' || typeof layout.height === 'number')) {
    layout = { ...layout }
    if (typeof layout.width === 'number') layout.width = Math.ceil(layout.width * applied)
    if (typeof layout.height === 'number') layout.height = Math.ceil(layout.height * applied)
  }
  if (Platform.OS === 'android') layout = nudged(layout)
  // The cut follows the designed size, not the scaled one, so a title does not change face with the text size.
  const font = serif ? serifFont(size, italic) : fonts[weight]
  const resolved = color ?? toneColor(theme, tone)
  // The two renderers cannot swap on a mounted Text, and callers do switch `lines` (1 at the default size, 2 at
  // large text), so each renderer gets its own key and a switch mounts a new Text.
  if (lines === 1) {
    return (
      <Text key="core-text" font={font} fontSize={fontSize} color={resolved} numberOfLines={1} iosRenderer="core-text" textAlign={align} layout={layout} style={style} gestureRecognizers={gestureRecognizers}>
        {children}
      </Text>
    )
  }
  return (
    <Text key="label" font={font} fontSize={fontSize} color={resolved} numberOfLines={lines} iosRenderer="label" textAlign={align} lineHeight={scaledLineHeight} layout={layout} style={style} gestureRecognizers={gestureRecognizers}>
      {children}
    </Text>
  )
}
