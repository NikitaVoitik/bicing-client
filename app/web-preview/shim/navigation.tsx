// `nitro-ui-navigation` for the browser. The routing is the real thing: React Navigation's core and StackRouter, the
// same packages the native stack uses, so push, pop, goBack, dispatch, options, focus and blur behave as in the app.
// Only the presenting is replaced: screens are stacked <div>s, and a `modal` screen is drawn as an iOS page sheet.
import { BaseNavigationContainer, createNavigationContainerRef, createNavigatorFactory, useNavigation, useNavigationBuilder, useRoute } from '@react-navigation/core'
import { StackActions, StackRouter } from '@react-navigation/routers'
import { useMemo, type ReactNode } from 'react'
import { device } from './env'
import { PreviewRoot, makeController, screenController } from './renderer'

export { useNavigation, useRoute }

const navigationRef = createNavigationContainerRef()

/** For capture.ts and the browser console: `__ferroNav.push('Chat', { chatId })`, `__ferroNav.back()`. */
;(globalThis as Record<string, unknown>).__ferroNav = {
  ref: navigationRef,
  push: (name: string, params?: object) => navigationRef.dispatch(StackActions.push(name, params)),
  back: () => navigationRef.goBack(),
  routes: () => navigationRef.getRootState()?.routes.map((route) => route.name) ?? [],
  ready: () => navigationRef.isReady(),
}

export function NavigationContainer(props: { children: ReactNode }) {
  return <BaseNavigationContainer ref={navigationRef as never} {...props} />
}

/** Where a full-height page sheet's top edge sits on an iPhone: 10 pt under the status bar. */
const SHEET_TOP = device.insetTop + 10

type Options = { presentation?: 'card' | 'modal'; sheetAllowedDetents?: number[]; sheetInitialDetentIndex?: number | 'last'; sheetCornerRadius?: number }

function Sheet({ options, children }: { options: Options; children: ReactNode }) {
  const detents = options.sheetAllowedDetents !== undefined && options.sheetAllowedDetents.length > 0 ? options.sheetAllowedDetents : [1]
  const index = options.sheetInitialDetentIndex === 'last' ? detents.length - 1 : (options.sheetInitialDetentIndex ?? 0)
  const fraction = Math.min(1, Math.max(0.1, detents[index] ?? 1))
  const full = device.height - SHEET_TOP
  const height = Math.round(full * fraction)
  const radius = options.sheetCornerRadius ?? 10
  // Inside a sheet the top inset is zero; the home indicator is still there.
  const controller = useMemo(() => makeController({ top: 0, right: 0, bottom: device.insetBottom, left: 0 }, () => ({ width: device.width, height: height })), [height])
  return (
    <>
      <div className="nv" data-nav="sheet-dim" style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.2)' }} />
      <div className="nv" data-nav="sheet" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height, borderTopLeftRadius: radius, borderTopRightRadius: radius, overflow: 'hidden' }}>
        <PreviewRoot controller={controller}>{children}</PreviewRoot>
      </div>
    </>
  )
}

function StackNavigator(props: Record<string, unknown>) {
  const { state, descriptors, render } = useNavigationBuilder(StackRouter, props as never)
  const routes = state.routes
  const presentation = routes.map((route) => (descriptors[route.key]?.options as Options | undefined)?.presentation ?? 'card')
  let topCard = 0
  presentation.forEach((kind, index) => {
    if (kind !== 'modal') topCard = index
  })
  const screens = routes.map((route, index) => {
    const descriptor = descriptors[route.key]
    if (descriptor === undefined) throw new Error(`Missing descriptor for ${route.name}`)
    const element = descriptor.render()
    if (presentation[index] === 'modal') {
      return (
        <div key={route.key} className="nv" data-nav="screen" data-route={route.name} style={{ position: 'absolute', inset: 0, visibility: index < topCard ? 'hidden' : 'visible' }}>
          <Sheet options={descriptor.options as Options}>{element}</Sheet>
        </div>
      )
    }
    // A card under the top card is laid out (it keeps its state and measurements) and not drawn.
    return (
      <div key={route.key} className="nv" data-nav="screen" data-route={route.name} style={{ position: 'absolute', inset: 0, visibility: index < topCard ? 'hidden' : 'visible' }}>
        <PreviewRoot controller={screenController}>{element}</PreviewRoot>
      </div>
    )
  })
  return render(
    <div className="nv" data-nav="stack" style={{ flexGrow: 1, flexBasis: '0%', overflow: 'hidden', background: '#000' }}>
      {screens}
    </div>,
  )
}

export const createStackNavigator = createNavigatorFactory(StackNavigator as never) as unknown as <ParamList>() => any

export type StackNavigationOptions = Options & Record<string, unknown>
export type StackNavigationProp<ParamList, RouteName = keyof ParamList> = any
