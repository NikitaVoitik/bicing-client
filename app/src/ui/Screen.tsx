import { useEffect, useState, type ReactNode } from 'react'
import { ScrollView, ScrollViewContent, View, useSafeAreaInsets } from 'nitro-ui-renderer'
import { useNavigation } from 'nitro-ui-navigation'
import { useRideBannerSpace } from '../features/ride/RideBanner'
import { useTextScale } from '../lib/textScale'
import { gutter, useTheme } from '../theme'
import { RoundButton } from './Basics'
import { useKeyboard } from './keyboard'
import { useMeasured } from './measure'
import { ToastHost } from './Toast'
import { Txt } from './Txt'

/** The nav bar of a pushed screen: 10 above a 40 pt row, 8 below. */
export const HEADER_HEIGHT = 58
/** The tab bar's content above the bottom inset. */
export const TAB_BAR_HEIGHT = 52

export type ScreenProps = {
  children: ReactNode
  /** Centred nav-bar title (16 / 600). With `large`, the 40 pt serif title of a title block. */
  title?: string
  /** Title block (tab roots): kicker line, then the title, with round buttons right. */
  large?: boolean
  /** The line above a large title, or under a nav-bar title. */
  subtitle?: string
  /** Show a back (or close) control. Defaults to true for screens that are not tab roots. */
  back?: boolean | 'close'
  onBack?: () => void
  right?: ReactNode
  /** Wrap children in a scroll view. Use `false` for screens that own a `List` or a map. */
  scroll?: boolean
  /** Docked under the content, above the keyboard and the home indicator. */
  footer?: ReactNode
  /** A tab root: leaves room for the tab bar. */
  tabbed?: boolean
  /** Horizontal padding for scroll content. Defaults to the page gutter. */
  padded?: boolean
  /** Drawn over everything in the screen, after the footer. */
  overlay?: ReactNode
}

/**
 * Page chrome shared by every screen: background, safe areas, nav bar or title block, optional scroll and footer.
 * Native navigation bars are hidden app-wide.
 */
export function Screen({ children, title, large = false, subtitle, back, onBack, right, scroll = true, footer, tabbed = false, padded = true, overlay }: ScreenProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const navigation = useNavigation()
  // Inside a sheet the top inset is zero; keep the header clear of the sheet grabber.
  const inSheet = insets.top < 20
  const top = inSheet ? 14 : insets.top
  const showBack = back ?? (tabbed === false && large === false)
  const goBack = onBack ?? (() => navigation.goBack())
  const banner = useRideBannerSpace()
  const bottomSpace = keyboard > 0 ? insets.bottom + keyboard : insets.bottom + (tabbed ? TAB_BAR_HEIGHT + banner : 0)
  const [footerHeight, setFooterHeight] = useState(0)

  const navBar =
    large === false && (title !== undefined || showBack !== false || right !== undefined) ? (
      <View layout={{ minHeight: HEADER_HEIGHT, paddingTop: 10, paddingBottom: 8, paddingHorizontal: gutter, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View layout={{ minWidth: 40, flexDirection: 'row' }}>{showBack !== false ? <RoundButton name={showBack === 'close' ? 'close' : 'chevron-left'} onPress={goBack} /> : null}</View>
        <View layout={{ flex: 1, alignItems: 'center' }}>
          {title !== undefined ? (
            <Txt size={16} weight="semibold" align="center" lines={2}>
              {title}
            </Txt>
          ) : null}
          {subtitle !== undefined ? (
            <Txt size={12.5} tone="text2" lines={1}>
              {subtitle}
            </Txt>
          ) : null}
        </View>
        <View layout={{ minWidth: 40, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>{right}</View>
      </View>
    ) : null

  const block = large ? <TitleBlock title={title ?? ''} kicker={subtitle} right={right} /> : null

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.bg }}>
      <View layout={{ height: top }} />
      {navBar}
      {scroll ? null : block}
      {scroll ? (
        <ScrollView layout={{ flex: 1 }} contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false}>
          <ScrollViewContent layout={{ paddingBottom: footer !== undefined ? 24 : bottomSpace + 24 }}>
            {block}
            <View layout={{ paddingHorizontal: padded ? gutter : 0 }}>{children}</View>
          </ScrollViewContent>
        </ScrollView>
      ) : (
        <View layout={{ flex: 1 }}>{children}</View>
      )}
      {footer !== undefined ? <Footer onHeight={setFooterHeight}>{footer}</Footer> : null}
      {overlay}
      <ToastHost tabOffset={tabbed ? TAB_BAR_HEIGHT + banner : 0} dockOffset={footer !== undefined ? 66 : 0} dockHeight={footer !== undefined && footerHeight > 0 ? footerHeight : undefined} />
    </View>
  )
}

/** Kicker, then the 34 pt serif title, left; round buttons right, bottom-aligned with the title. */
export function TitleBlock({ title, kicker, right, top = 14 }: { title: string; kicker?: string; right?: ReactNode; top?: number }) {
  useTextScale()
  return (
    <View layout={{ paddingTop: top, paddingHorizontal: gutter, paddingBottom: 16 }}>
      {kicker !== undefined ? (
        <Txt size={14} weight="medium" tone="text2" lineHeight={19} layout={{ marginBottom: 2 }}>
          {kicker}
        </Txt>
      ) : null}
      <View layout={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <Txt size={34} serif lines={1} layout={{ flex: 1, flexShrink: 1 }}>
          {title}
        </Txt>
        {right !== undefined ? <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>{right}</View> : null}
      </View>
    </View>
  )
}

/** The docked action: `bg`, a hairline on top, 12 above the button and the bottom inset below it; on the keyboard when it is up. */
export function Footer({ children, onHeight }: { children: ReactNode; onHeight?: (height: number) => void }) {
  const theme = useTheme()
  const [ref, size] = useMeasured()
  useEffect(() => {
    if (size.height > 0) onHeight?.(size.height)
  }, [size.height, onHeight])
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const bottom = keyboard > 0 ? insets.bottom + keyboard + 12 : Math.max(insets.bottom, 16)
  return (
    <View ref={ref} style={{ background: theme.bg }}>
      <View layout={{ height: 1 }} style={{ background: theme.line }} />
      <View layout={{ paddingHorizontal: gutter, paddingTop: 12, paddingBottom: bottom }}>{children}</View>
    </View>
  )
}
