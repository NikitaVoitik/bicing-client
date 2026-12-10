import { useEffect, useRef, useState, type ComponentType } from 'react'
import { View, useSafeAreaInsets } from 'nitro-ui-renderer'
import { useNavigation } from 'nitro-ui-navigation'
import { refreshTextScale } from '../lib/textScale'
import type { TabName } from '../nav'
import { useTheme } from '../theme'
import { Icon, type IconName } from '../ui/Icon'
import { Pressable } from '../ui/Pressable'
import { TAB_BAR_HEIGHT } from '../ui/Screen'
import { Txt } from '../ui/Txt'
import { ReservationBanner } from '../features/reservation/ReservationBanner'
import { RideBanner } from '../features/ride/RideBanner'
import { useNav } from '../nav'
import { setTab, useTab } from './tabs'

export type TabDef = { name: TabName; label: string; icon: IconName; component: ComponentType }

/**
 * Top-level tabs. Each tab mounts the first time it is opened and then stays mounted, so switching back is
 * instant and keeps the map where it was. Inactive tabs are moved off screen instead of unmounted.
 */
export function Main({ tabs }: { tabs: readonly TabDef[] }) {
  const theme = useTheme()
  const active = useTab()
  const opened = useRef(new Set<TabName>([active]))
  opened.current.add(active)
  useEffect(() => {
    refreshTextScale()
  }, [active])

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.bg }}>
      {tabs.map((tab) => {
        if (opened.current.has(tab.name) === false) return null
        const isActive = tab.name === active
        const Component = tab.component
        return (
          <View key={tab.name} isUserInteractionEnabled={isActive} layout={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} style={{ translateX: isActive ? 0 : 100000 }}>
            <Component />
          </View>
        )
      })}
      <TabBar tabs={tabs} active={active} />
    </View>
  )
}

/** Whether `tab` is the one on screen and Main is the top screen (nothing pushed or presented over it). */
export function useTabVisible(tab: TabName): boolean {
  const active = useTab()
  const navigation = useNavigation()
  const [focused, setFocused] = useState(() => navigation.isFocused())
  useEffect(() => {
    const offFocus = navigation.addListener('focus', () => setFocused(true))
    const offBlur = navigation.addListener('blur', () => setFocused(false))
    return () => {
      offFocus()
      offBlur()
    }
  }, [navigation])
  return active === tab && focused
}

function TabBar({ tabs, active }: { tabs: readonly TabDef[]; active: TabName }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  return (
    <View layout={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <ReservationBanner onOpen={(id) => nav.push('Station', { id: id })} />
      <RideBanner />
      <View layout={{ paddingBottom: insets.bottom }} style={{ background: theme.bg }}>
        <View layout={{ height: 1 }} style={{ background: theme.line }} />
        <View layout={{ height: TAB_BAR_HEIGHT - 1, flexDirection: 'row', paddingHorizontal: 8 }}>
          {tabs.map((tab) => {
            const isActive = tab.name === active
            const color = isActive ? theme.accentText : theme.text3
            return (
              <Pressable key={tab.name} onPress={() => setTab(tab.name)} feedback={false} layout={{ flex: 1, height: TAB_BAR_HEIGHT, paddingTop: 7, alignItems: 'center', gap: 3 }}>
                <Icon name={tab.icon} size={24} color={color} />
                <Txt size={11} weight="semibold" color={color} lines={1} capped>
                  {tab.label}
                </Txt>
              </Pressable>
            )
          })}
        </View>
      </View>
    </View>
  )
}
