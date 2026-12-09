// A DOM implementation of the part of `nitro-ui-renderer` that Ferro uses. Not a renderer: every primitive is a
// react-dom component that draws a <div> with CSS chosen to follow NitroUI's layout rules (Yoga-style flexbox:
// column by default, stretch, no shrinking, every view a positioned box). See README.md for what this cannot show.
import { createContext, createElement, memo, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ReactNode, type Ref } from 'react'
import { createRoot } from 'react-dom/client'
import { normalizeColor } from '../../node_modules/nitro-ui-renderer/src/normalizeColor'
import { ListDataSource, createListDataSource, type ListDataSourceEntry } from '../../node_modules/nitro-ui-renderer/src/components/List/ListDataSource'
import { device, getScheme, keyboardInset, setFocusedField, setKeyboardMode, getKeyboardMode, setSchemeOverride, subscribeEnv } from './env'
import { DeviceChrome } from './chrome'
import { ImageLoader } from './hybrids'

export { ListDataSource, createListDataSource }

// ------------------------------------------------------------------ colours

export type ColorValue = number | string

export function processColor(color: ColorValue): number {
  const rgba = normalizeColor(color)
  if (rgba === null) throw new Error(`Invalid color "${color}".`)
  return rgba
}

export function cssColor(color: ColorValue | undefined): string | undefined {
  if (color === undefined) return undefined
  if (typeof color === 'string') return color
  return `#${(color >>> 0).toString(16).padStart(8, '0')}`
}

// ------------------------------------------------------------------ layout → CSS

type Layout = Record<string, unknown>

const px = (value: unknown): string | undefined => (value === undefined || value === null ? undefined : typeof value === 'number' ? (Number.isNaN(value) ? undefined : `${value}px`) : String(value))

/** NitroUI layout props as CSS. The defaults (column, stretch, shrink 0, relative) come from the `.nv` class. */
export function layoutCss(layout: Layout | undefined, css: CSSProperties = {}): CSSProperties {
  if (layout === undefined) return css
  const l = layout
  const set = (key: keyof CSSProperties, value: unknown): void => {
    if (value !== undefined) (css as Record<string, unknown>)[key] = value
  }
  if (l.position !== undefined) set('position', l.position)
  if (l.position !== 'static') {
    set('top', px(l.top))
    set('right', px(l.right))
    set('bottom', px(l.bottom))
    set('left', px(l.left))
  }
  // flex: n > 0 is grow n on a zero basis; n < 0 is shrink -n. `0%` (not 0) so a growing child of an unsized
  // container is as large as its content, as in Yoga.
  const flex = typeof l.flex === 'number' ? l.flex : 0
  const grow = l.flexGrow ?? (flex > 0 ? flex : undefined)
  const shrink = l.flexShrink ?? (flex < 0 ? -flex : undefined)
  set('flexGrow', grow)
  set('flexShrink', shrink)
  if (flex > 0) set('flexBasis', '0%')
  set('flexDirection', l.flexDirection)
  set('flexWrap', l.flexWrap)
  if (l.gap !== undefined) set('gap', px(l.gap))
  if (l.rowGap !== undefined) set('rowGap', px(l.rowGap))
  if (l.columnGap !== undefined) set('columnGap', px(l.columnGap))
  set('justifyContent', l.justifyContent)
  set('alignItems', l.alignItems)
  set('alignSelf', l.alignSelf)
  set('width', px(l.width))
  set('height', px(l.height))
  set('aspectRatio', l.aspectRatio)
  set('minWidth', px(l.minWidth))
  set('maxWidth', px(l.maxWidth))
  set('minHeight', px(l.minHeight))
  set('maxHeight', px(l.maxHeight))
  set('marginTop', px(l.marginTop ?? l.marginVertical ?? l.margin))
  set('marginBottom', px(l.marginBottom ?? l.marginVertical ?? l.margin))
  set('marginLeft', px(l.marginLeft ?? l.marginHorizontal ?? l.margin))
  set('marginRight', px(l.marginRight ?? l.marginHorizontal ?? l.margin))
  set('paddingTop', px(l.paddingTop ?? l.paddingVertical ?? l.padding))
  set('paddingBottom', px(l.paddingBottom ?? l.paddingVertical ?? l.padding))
  set('paddingLeft', px(l.paddingLeft ?? l.paddingHorizontal ?? l.padding))
  set('paddingRight', px(l.paddingRight ?? l.paddingHorizontal ?? l.padding))
  if (l.overflow === 'hidden') set('overflow', 'hidden')
  else if (l.overflow === 'scroll') set('overflow', 'auto')
  if (l.borderWidth !== undefined) set('borderWidth', px(l.borderWidth))
  return css
}

type Style = Record<string, unknown>
const CORNERS: Record<string, keyof CSSProperties> = { topLeft: 'borderTopLeftRadius', topRight: 'borderTopRightRadius', bottomLeft: 'borderBottomLeftRadius', bottomRight: 'borderBottomRightRadius' }

function gradientCss(gradient: { colors: ColorValue[]; locations?: number[]; start?: { x: number; y: number }; end?: { x: number; y: number } }): string {
  const start = gradient.start ?? { x: 0.5, y: 0 }
  const end = gradient.end ?? { x: 0.5, y: 1 }
  // 0deg points up in CSS; the angle is taken in the unit square, which is exact for axis-aligned gradients.
  const angle = (Math.atan2(end.x - start.x, -(end.y - start.y)) * 180) / Math.PI
  const stops = gradient.colors.map((color, index) => {
    const at = gradient.locations?.[index]
    return at === undefined ? cssColor(color) : `${cssColor(color)} ${at * 100}%`
  })
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`
}

/** NitroUI style props as CSS. */
export function styleCss(style: Style | undefined, css: CSSProperties = {}): CSSProperties {
  if (style === undefined) return css
  const s = style
  if (s.opacity !== undefined) css.opacity = s.opacity as number
  if (s.background !== undefined) {
    if (typeof s.background === 'object' && s.background !== null) css.backgroundImage = gradientCss(s.background as Parameters<typeof gradientCss>[0])
    else css.backgroundColor = cssColor(s.background as ColorValue)
  }
  if (s.borderColor !== undefined) css.borderColor = cssColor(s.borderColor as ColorValue)
  if (s.cornerRadius !== undefined) {
    const radius = `${s.cornerRadius as number}px`
    const corners = s.maskedCorners as string[] | undefined
    if (corners === undefined) css.borderRadius = radius
    else for (const corner of corners) (css as Record<string, unknown>)[CORNERS[corner] as string] = radius
  }
  const tx = (s.translateX as number | undefined) ?? 0
  const ty = (s.translateY as number | undefined) ?? 0
  if (s.translateX !== undefined || s.translateY !== undefined) css.translate = `${tx}px ${ty}px`
  if (s.scale !== undefined || s.scaleX !== undefined || s.scaleY !== undefined) {
    const scale = (s.scale as number | undefined) ?? 1
    css.scale = `${(s.scaleX as number | undefined) ?? scale} ${(s.scaleY as number | undefined) ?? scale}`
  }
  if (s.rotate !== undefined) css.rotate = `${s.rotate as number}deg`
  const shadows = s.boxShadow as readonly { offsetX: number; offsetY: number; blurRadius?: number; spreadDistance?: number; inset?: boolean; color: ColorValue }[] | undefined
  if (shadows !== undefined && shadows.length > 0) {
    css.boxShadow = shadows.map((shadow) => `${shadow.inset === true ? 'inset ' : ''}${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blurRadius ?? 0}px ${shadow.spreadDistance ?? 0}px ${cssColor(shadow.color)}`).join(', ')
  }
  return css
}

// ------------------------------------------------------------------ the "native view" handle given to refs

export type Frame = { x: number; y: number; width: number; height: number }
export enum AnimationCurve {
  Linear,
  EaseIn,
  EaseOut,
  EaseInOut,
}
const EASING = ['linear', 'ease-in', 'ease-out', 'ease-in-out']

let animating: { seconds: number; easing: string } | undefined

class Animator {
  private readonly run: () => void
  constructor(seconds: number, easing: string, changes: () => void) {
    this.run = () => {
      const previous = animating
      animating = device.animations ? { seconds: seconds, easing: easing } : undefined
      try {
        changes()
      } finally {
        animating = previous
      }
    }
  }
  startAnimation(afterDelay?: number): void {
    if (afterDelay !== undefined && afterDelay > 0 && device.animations) setTimeout(this.run, afterDelay * 1000)
    else this.run()
  }
  pauseAnimation(): void {}
  stopAnimation(): void {}
}

/** The device frame, for window coordinates. */
export function phoneElement(): HTMLElement | null {
  return document.getElementById('phone')
}

export class DomView {
  readonly el: HTMLElement
  private translationValue = { x: 0, y: 0, z: 0 }
  private scaleValue = { x: 1, y: 1, z: 1 }
  private rotationValue = 0
  private transitionTimer: ReturnType<typeof setTimeout> | undefined
  constructor(el: HTMLElement) {
    this.el = el
  }
  /** Inside an `animate` block: the change eases instead of jumping. */
  private touch(): void {
    if (animating === undefined) return
    void this.el.offsetWidth
    const t = `${animating.seconds}s ${animating.easing}`
    this.el.style.transition = `opacity ${t}, translate ${t}, scale ${t}, rotate ${t}, background-color ${t}`
    if (this.transitionTimer !== undefined) clearTimeout(this.transitionTimer)
    this.transitionTimer = setTimeout(() => {
      this.el.style.transition = ''
    }, animating.seconds * 1000 + 60)
  }
  get parent(): DomView | undefined {
    const parent = this.el.parentElement
    return parent === null ? undefined : viewFor(parent)
  }
  get safeAreaInsets() {
    return { top: 0, right: 0, bottom: 0, left: 0 }
  }
  get opacity(): number {
    const value = this.el.style.opacity
    return value === '' ? 1 : Number(value)
  }
  set opacity(value: number) {
    this.touch()
    this.el.style.opacity = String(value)
  }
  get cornerRadius(): number {
    return parseFloat(this.el.style.borderRadius) || 0
  }
  set cornerRadius(value: number) {
    this.el.style.borderRadius = `${value}px`
  }
  get isUserInteractionEnabled(): boolean {
    return this.el.style.pointerEvents !== 'none'
  }
  set isUserInteractionEnabled(value: boolean) {
    this.el.style.pointerEvents = value ? '' : 'none'
  }
  setHidden(hidden: boolean): void {
    this.el.style.visibility = hidden ? 'hidden' : ''
  }
  setBackgroundColor(color?: number): void {
    this.touch()
    this.el.style.backgroundColor = cssColor(color) ?? ''
  }
  setBorderColor(color?: number): void {
    this.el.style.borderColor = cssColor(color) ?? ''
  }
  setTranslation(x: number, y: number, z: number): void {
    this.touch()
    this.translationValue = { x, y, z }
    this.el.style.translate = `${x}px ${y}px`
  }
  get translation() {
    return this.translationValue
  }
  setScale(x: number, y: number, z: number): void {
    this.touch()
    this.scaleValue = { x, y, z }
    this.el.style.scale = `${x} ${y}`
  }
  get scale() {
    return this.scaleValue
  }
  setRotation(degrees: number): void {
    this.touch()
    this.rotationValue = degrees
    this.el.style.rotate = `${degrees}deg`
  }
  get rotation(): number {
    return this.rotationValue
  }
  /** The layout frame in the parent, without transforms. */
  getFrame(): Frame {
    const el = this.el
    if (el.isConnected === false) return { x: 0, y: 0, width: 0, height: 0 }
    const computed = getComputedStyle(el)
    const width = parseFloat(computed.width)
    const height = parseFloat(computed.height)
    return { x: el.offsetLeft, y: el.offsetTop, width: Number.isFinite(width) ? width : el.offsetWidth, height: Number.isFinite(height) ? height : el.offsetHeight }
  }
  /** The frame on screen, in points from the phone's top left corner, transforms and scroll offsets included. */
  getFrameInWindow(): Frame {
    if (this.el.isConnected === false) return { x: 0, y: 0, width: 0, height: 0 }
    const rect = this.el.getBoundingClientRect()
    const origin = phoneElement()?.getBoundingClientRect()
    return { x: rect.left - (origin?.left ?? 0), y: rect.top - (origin?.top ?? 0), width: rect.width, height: rect.height }
  }
  setFrame(): void {}
  afterUpdate(): void {}
  setGestureRecognizers(): void {}
  animate(duration: number, curve: AnimationCurve, animations: () => void): Animator {
    return new Animator(duration, EASING[curve] ?? 'ease', animations)
  }
  animateSpring(duration: number, dampingRatio: number, animations: () => void): Animator {
    // A critically damped spring is close to an ease-out; less damping gets a little overshoot.
    const easing = dampingRatio >= 0.95 ? 'cubic-bezier(0.2, 0.9, 0.3, 1)' : 'cubic-bezier(0.3, 1.4, 0.5, 1)'
    return new Animator(duration, easing, animations)
  }
  // Scroll views and lists.
  private scrollListener: (() => void) | undefined
  setOnScroll(callback: ((event: { contentOffset: { x: number; y: number } }) => void) | undefined): void {
    if (this.scrollListener !== undefined) this.el.removeEventListener('scroll', this.scrollListener)
    this.scrollListener = undefined
    if (callback === undefined) return
    this.scrollListener = () => callback({ contentOffset: { x: this.el.scrollLeft, y: this.el.scrollTop } })
    this.el.addEventListener('scroll', this.scrollListener, { passive: true })
  }
}

const views = new WeakMap<HTMLElement, DomView>()
export function viewFor(el: HTMLElement): DomView {
  let view = views.get(el)
  if (view === undefined) {
    view = new DomView(el)
    views.set(el, view)
  }
  return view
}

// ------------------------------------------------------------------ gestures

export enum GestureRecognizerState {
  Possible,
  Began,
  Changed,
  Ended,
  Cancelled,
  Failed,
}

type Point = { x: number; y: number }

class GestureRecognizer {
  isEnabled = true
  state: GestureRecognizerState = GestureRecognizerState.Possible
  numberOfTouches = 0
  dispose(): void {}
}
export class TapGestureRecognizer extends GestureRecognizer {
  numberOfTapsRequired = 1
  numberOfTouchesRequired = 1
  gestureRecognizerShouldBegin?: (recognizer: TapGestureRecognizer, view: DomView) => boolean
  onTap?: (recognizer: TapGestureRecognizer, view: DomView) => void
}
export class LongPressGestureRecognizer extends GestureRecognizer {
  minimumPressDuration = 0.5
  allowableMovement = 10
  numberOfTapsRequired = 0
  numberOfTouchesRequired = 1
  gestureRecognizerShouldBegin?: (recognizer: LongPressGestureRecognizer, view: DomView) => boolean
  onLongPress?: (recognizer: LongPressGestureRecognizer, view: DomView) => void
}
export class PanGestureRecognizer extends GestureRecognizer {
  maximumNumberOfTouches = 10
  minimumNumberOfTouches = 1
  moved: Point = { x: 0, y: 0 }
  speed: Point = { x: 0, y: 0 }
  gestureRecognizerShouldBegin?: (recognizer: PanGestureRecognizer, view: DomView) => boolean
  onPan?: (recognizer: PanGestureRecognizer, view: DomView) => void
  translation(): Point {
    return this.moved
  }
  velocity(): Point {
    return this.speed
  }
}

/** One per press, shared by every view under the pointer: the first recognizer to fire takes the gesture. */
type Press = { claimed: boolean }
const PRESS = Symbol('press')

function attachGestures(el: HTMLElement, recognizers: readonly GestureRecognizer[]): () => void {
  const view = viewFor(el)
  const onDown = (down: PointerEvent): void => {
    if (down.button !== 0) return
    const holder = down as unknown as { [PRESS]?: Press }
    const press = (holder[PRESS] ??= { claimed: false })
    const active = recognizers.filter((recognizer) => recognizer.isEnabled)
    const taps = active.filter((r): r is TapGestureRecognizer => r instanceof TapGestureRecognizer)
    const holds = active.filter((r): r is LongPressGestureRecognizer => r instanceof LongPressGestureRecognizer)
    const pans = active.filter((r): r is PanGestureRecognizer => r instanceof PanGestureRecognizer)
    let moved = false
    let last = { x: down.clientX, y: down.clientY, t: performance.now() }
    let held: LongPressGestureRecognizer | undefined
    let panDecided = false
    const panning: PanGestureRecognizer[] = []
    const timers = holds.map((hold) =>
      setTimeout(() => {
        if (moved || press.claimed) return
        if (hold.gestureRecognizerShouldBegin?.(hold, view) === false) return
        press.claimed = true
        held = hold
        hold.state = GestureRecognizerState.Began
        hold.onLongPress?.(hold, view)
      }, hold.minimumPressDuration * 1000),
    )
    const onMove = (move: PointerEvent): void => {
      const dx = move.clientX - down.clientX
      const dy = move.clientY - down.clientY
      const now = performance.now()
      const dt = Math.max(1, now - last.t) / 1000
      const speed = { x: (move.clientX - last.x) / dt, y: (move.clientY - last.y) / dt }
      last = { x: move.clientX, y: move.clientY, t: now }
      if (moved === false && Math.hypot(dx, dy) > 10) {
        moved = true
        for (const timer of timers) clearTimeout(timer)
      }
      if (moved === false) return
      for (const pan of pans) {
        pan.moved = { x: dx, y: dy }
        pan.speed = speed
      }
      if (panDecided === false) {
        panDecided = true
        if (press.claimed) return
        for (const pan of pans) {
          if (pan.gestureRecognizerShouldBegin?.(pan, view) === false) continue
          press.claimed = true
          pan.state = GestureRecognizerState.Began
          pan.onPan?.(pan, view)
          panning.push(pan)
        }
        return
      }
      for (const pan of panning) {
        pan.state = GestureRecognizerState.Changed
        pan.onPan?.(pan, view)
      }
    }
    const finish = (cancelled: boolean): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      for (const timer of timers) clearTimeout(timer)
      if (held !== undefined) {
        held.state = cancelled ? GestureRecognizerState.Cancelled : GestureRecognizerState.Ended
        held.onLongPress?.(held, view)
        held.state = GestureRecognizerState.Possible
        return
      }
      if (panning.length > 0) {
        for (const pan of panning) {
          pan.state = cancelled ? GestureRecognizerState.Cancelled : GestureRecognizerState.Ended
          pan.onPan?.(pan, view)
          pan.state = GestureRecognizerState.Possible
        }
        return
      }
      if (cancelled || moved || press.claimed) return
      for (const tap of taps) {
        if (tap.gestureRecognizerShouldBegin?.(tap, view) === false) continue
        press.claimed = true
        tap.state = GestureRecognizerState.Ended
        tap.onTap?.(tap, view)
        tap.state = GestureRecognizerState.Possible
        break
      }
    }
    const onUp = (): void => finish(false)
    const onCancel = (): void => finish(true)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }
  el.addEventListener('pointerdown', onDown)
  return () => el.removeEventListener('pointerdown', onDown)
}

function useGestures(ref: { current: HTMLElement | null }, recognizers: readonly GestureRecognizer[] | undefined): void {
  useEffect(() => {
    const el = ref.current
    if (el === null || recognizers === undefined || recognizers === null || recognizers.length === 0) return
    return attachGestures(el, recognizers)
  }, [ref, recognizers])
}

// ------------------------------------------------------------------ View

type SharedProps = {
  layout?: Layout
  style?: Style
  gestureRecognizers?: readonly GestureRecognizer[]
  isUserInteractionEnabled?: boolean
  children?: ReactNode
  ref?: Ref<DomView>
}
export type ViewProps = SharedProps
export type SharedViewProps = SharedProps

function boxCss(layout: Layout | undefined, style: Style | undefined, interactive: boolean | undefined): CSSProperties {
  const css = styleCss(style, layoutCss(layout))
  if (interactive === false) css.pointerEvents = 'none'
  return css
}

export function View({ layout, style, gestureRecognizers, isUserInteractionEnabled, children, ref }: SharedProps) {
  const el = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => viewFor(el.current as HTMLElement), [])
  useGestures(el, gestureRecognizers)
  return (
    <div ref={el} className="nv" style={boxCss(layout, style, isUserInteractionEnabled)}>
      {children}
    </div>
  )
}

export const MaskedView = View

// ------------------------------------------------------------------ Text

export type TextProps = Omit<SharedProps, 'children'> & {
  children?: string | string[]
  text?: string
  color?: ColorValue
  fontSize?: number
  fontWeight?: 'regular' | 'medium' | 'semibold' | 'bold'
  font?: string
  lineHeight?: number
  textAlign?: 'start' | 'center' | 'end' | 'justify'
  numberOfLines?: number
  ellipsizeMode?: 'tail' | 'clip'
  iosRenderer?: 'label' | 'core-text'
}

const WEIGHTS = { regular: 400, medium: 500, semibold: 600, bold: 700 }
export const SYSTEM_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

export function fontFamily(font: string | undefined): string {
  return font === undefined ? SYSTEM_FONT : `"${font}", ${SYSTEM_FONT}`
}

const lineRatios = new Map<string, number>()

/**
 * The height of one line of text with no `lineHeight`: the font's own line, rounded up to a whole point. Native
 * labels and fields come out that way (measured against simulator screenshots: a 13.5 pt Figtree label is 17 pt
 * tall, not 16.2), and without it every label on a page sits a fraction too high.
 */
export function naturalLineHeight(font: string | undefined, fontSize: number): number {
  const family = fontFamily(font)
  let ratio = lineRatios.get(family)
  if (ratio === undefined) {
    const probe = document.createElement('div')
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;line-height:normal;font-size:200px;font-family:${family}`
    probe.textContent = 'Hg'
    document.body.appendChild(probe)
    ratio = probe.getBoundingClientRect().height / 200
    probe.remove()
    if (!(ratio > 0.5 && ratio < 3)) ratio = 1.2
    lineRatios.set(family, ratio)
  }
  return Math.ceil(ratio * fontSize - 0.01)
}

export function Text({ layout, style, gestureRecognizers, isUserInteractionEnabled, children, text, color, fontSize, fontWeight, font, lineHeight, textAlign, numberOfLines, ellipsizeMode, ref }: TextProps) {
  const el = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => viewFor(el.current as HTMLElement), [])
  useGestures(el, gestureRecognizers)
  const css = boxCss(layout, style, isUserInteractionEnabled)
  css.fontFamily = fontFamily(font)
  css.fontSize = `${fontSize ?? 17}px`
  css.fontWeight = font === undefined ? WEIGHTS[fontWeight ?? 'regular'] : 'normal'
  css.color = cssColor(color) ?? '#000000'
  css.lineHeight = `${lineHeight ?? naturalLineHeight(font, fontSize ?? 17)}px`
  if (textAlign !== undefined) css.textAlign = textAlign
  const lines = numberOfLines ?? 0
  let className = 'nt'
  if (lines === 1) {
    className = 'nt nt1'
    css.textOverflow = ellipsizeMode === 'clip' ? 'clip' : 'ellipsis'
  } else if (lines > 1) {
    className = 'nt ntn'
    ;(css as Record<string, unknown>).WebkitLineClamp = lines
  }
  const content = text ?? (Array.isArray(children) ? children.join('') : children)
  return (
    <div ref={el} className={className} style={css}>
      {content}
    </div>
  )
}

// ------------------------------------------------------------------ Image

export type ImageProps = Omit<SharedProps, 'children'> & {
  image?: ImageLoader
  resizeMode?: 'cover' | 'contain' | 'center' | 'stretch'
  recyclingKey?: string
  decodeSize?: string
  androidEnableHardwareBitmap?: boolean
}

const SIZES = { cover: 'cover', contain: 'contain', center: 'auto', stretch: '100% 100%' }

export function Image({ layout, style, gestureRecognizers, isUserInteractionEnabled, image, resizeMode, ref }: ImageProps) {
  const el = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => viewFor(el.current as HTMLElement), [])
  useGestures(el, gestureRecognizers)
  const [, setTick] = useState(0)
  useEffect(() => {
    if (image === undefined || image.url !== undefined) return
    let live = true
    void image.ready.then(() => {
      if (live) setTick((tick) => tick + 1)
    })
    return () => {
      live = false
    }
  }, [image])
  const { tintColor, filter, ...rest } = (style ?? {}) as Style & { tintColor?: ColorValue; filter?: readonly { dropShadow: { offsetX: number; offsetY: number; standardDeviation?: number; color: ColorValue } }[] }
  const css = boxCss(layout, rest, isUserInteractionEnabled)
  const url = image?.url
  const size = SIZES[resizeMode ?? 'cover']
  if (url !== undefined) {
    const source = `url("${url}")`
    if (tintColor !== undefined) {
      // Every painted pixel takes the tint and keeps its alpha.
      css.backgroundColor = cssColor(tintColor)
      css.maskImage = source
      css.maskSize = size
      css.maskRepeat = 'no-repeat'
      css.maskPosition = 'center'
      ;(css as Record<string, unknown>).WebkitMaskImage = source
      ;(css as Record<string, unknown>).WebkitMaskSize = size
      ;(css as Record<string, unknown>).WebkitMaskRepeat = 'no-repeat'
      ;(css as Record<string, unknown>).WebkitMaskPosition = 'center'
    } else {
      css.backgroundImage = source
      css.backgroundSize = size
      css.backgroundRepeat = 'no-repeat'
      css.backgroundPosition = 'center'
    }
  }
  if (filter !== undefined && filter.length > 0) {
    css.filter = filter.map(({ dropShadow }) => `drop-shadow(${dropShadow.offsetX}px ${dropShadow.offsetY}px ${dropShadow.standardDeviation ?? 0}px ${cssColor(dropShadow.color)})`).join(' ')
  }
  return <div ref={el} className="nv" style={css} />
}

// ------------------------------------------------------------------ ScrollView

export type ScrollEvent = { contentOffset: Point }

export type ScrollViewProps = SharedProps & {
  onScroll?: (event: ScrollEvent) => void
  showsVerticalScrollIndicator?: boolean
  showsHorizontalScrollIndicator?: boolean
  contentInsetAdjustmentBehavior?: string
  isNestedScrollingEnabled?: boolean
}

export function ScrollView({ layout, style, gestureRecognizers, isUserInteractionEnabled, onScroll, children, ref }: ScrollViewProps) {
  const el = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => viewFor(el.current as HTMLElement), [])
  useGestures(el, gestureRecognizers)
  useLayoutEffect(() => {
    const node = el.current
    if (node === null || onScroll === undefined) return
    const listener = (): void => onScroll({ contentOffset: { x: node.scrollLeft, y: node.scrollTop } })
    node.addEventListener('scroll', listener, { passive: true })
    return () => node.removeEventListener('scroll', listener)
  }, [onScroll])
  const css = boxCss({ flex: 1, overflow: 'scroll', ...layout }, style, isUserInteractionEnabled)
  // In Yoga a growing scroll view starts from a zero basis that wins over its `height`, so in a parent as tall as its
  // content (a half sheet) it gets no height at all; seen on iPhone with the muscle-map sheet and the icon picker.
  // CSS reads `0%` in such a parent as "as tall as the content", which hid that: a scroll view grows from 0px here.
  if (css.flexBasis === '0%') css.flexBasis = '0px'
  return (
    <div ref={el} className="nv ns" style={css}>
      {children}
    </div>
  )
}

export function ScrollViewContent({ layout, style, gestureRecognizers, isUserInteractionEnabled, children, ref }: SharedProps) {
  const el = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => viewFor(el.current as HTMLElement), [])
  useGestures(el, gestureRecognizers)
  // Content that lays out in a row scrolls sideways: it is as wide as its children, never narrower than the view.
  const sideways = layout?.flexDirection === 'row' && layout?.flexWrap !== 'wrap'
  const css = boxCss(layout, style, isUserInteractionEnabled)
  if (sideways) {
    css.alignSelf = 'flex-start'
    css.width = 'max-content'
    css.minWidth = '100%'
  }
  return (
    <div ref={el} className="nv" style={css}>
      {children}
    </div>
  )
}

// ------------------------------------------------------------------ List

export type ListItem<Types, Key extends keyof Types & string = keyof Types & string> = {
  [Type in Key]: { readonly key: string; readonly type: Type; readonly data: Types[Type]; readonly width?: number; readonly height?: number }
}[Key]
export type ListRenderers<Types> = { [Type in keyof Types & string]: (info: { item: ListItem<Types, Type>; index: number }) => ReactNode }

export type ListProps<Types> = Omit<SharedProps, 'children'> & {
  dataSource: ListDataSource<Types>
  anchorItem?: { type: string; key: string; alignment?: number }
  renderers: ListRenderers<Types>
  horizontal?: boolean
  estimatedItemSize?: number
  contentPadding?: { top?: number; right?: number; bottom?: number; left?: number }
  onScroll?: (event: ScrollEvent) => void
  refreshControl?: unknown
  showsVerticalScrollIndicator?: boolean
  showsHorizontalScrollIndicator?: boolean
}

type CellProps = { entry: ListDataSourceEntry<any>; index: number; renderers: ListRenderers<any>; horizontal: boolean }

// A row is drawn again only when its version changes, as the native list binds a retained cell.
const ListCell = memo(
  function ListCell({ entry, index, renderers, horizontal }: CellProps) {
    const item = entry.item as { type: string; width?: number; height?: number }
    const render = (renderers as Record<string, (info: { item: unknown; index: number }) => ReactNode>)[item.type]
    const css: CSSProperties = {}
    if (item.width !== undefined) css.width = `${item.width}px`
    if (item.height !== undefined) css.height = `${item.height}px`
    return (
      <div className="nv nlc" data-list-id={entry.id} style={css}>
        {render === undefined ? null : render({ item: entry.item, index: index })}
      </div>
    )
  },
  (a, b) => a.entry.id === b.entry.id && a.entry.version === b.entry.version && a.index === b.index && a.renderers === b.renderers && a.horizontal === b.horizontal,
)

/**
 * Every row is mounted (no recycling), in a scrolling <div>. `anchorItem` keeps its row aligned in the viewport
 * until the reader scrolls by hand (wheel or touch), as the native list does until a drag.
 */
export function List<Types>({ dataSource, renderers, anchorItem, horizontal = false, contentPadding, onScroll, layout, style, gestureRecognizers, isUserInteractionEnabled, ref }: ListProps<Types>) {
  const el = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => viewFor(el.current as HTMLElement), [])
  useGestures(el, gestureRecognizers)
  const snapshot = useSyncExternalStore(
    (listener) => dataSource.subscribe(listener),
    () => dataSource.getSnapshot(),
  )
  useLayoutEffect(() => {
    const node = el.current
    if (node === null || onScroll === undefined) return
    const listener = (): void => onScroll({ contentOffset: { x: node.scrollLeft, y: node.scrollTop } })
    node.addEventListener('scroll', listener, { passive: true })
    return () => node.removeEventListener('scroll', listener)
  }, [onScroll])

  const anchorType = anchorItem?.type
  const anchorKey = anchorItem?.key
  const alignment = anchorItem?.alignment ?? 0
  const anchored = useRef(false)
  const align = useRef<() => void>(() => undefined)
  align.current = () => {
    const node = el.current
    if (node === null || anchored.current === false || anchorType === undefined || anchorKey === undefined) return
    const id = JSON.stringify([anchorType, anchorKey])
    const row = node.querySelector<HTMLElement>(`[data-list-id=${CSS.escape(id)}]`)
    if (row === null) return
    const pad = { top: contentPadding?.top ?? 0, bottom: contentPadding?.bottom ?? 0, left: contentPadding?.left ?? 0, right: contentPadding?.right ?? 0 }
    if (horizontal) {
      const viewport = node.clientWidth - pad.left - pad.right
      node.scrollLeft = row.offsetLeft - pad.left - alignment * (viewport - row.offsetWidth)
    } else {
      const viewport = node.clientHeight - pad.top - pad.bottom
      node.scrollTop = row.offsetTop - pad.top - alignment * (viewport - row.offsetHeight)
    }
  }
  // A new key, type or alignment asks for the anchor again.
  useLayoutEffect(() => {
    anchored.current = anchorType !== undefined
    align.current()
  }, [anchorType, anchorKey, alignment])
  useLayoutEffect(() => {
    align.current()
  })
  useEffect(() => {
    const node = el.current
    const inner = content.current
    if (node === null || inner === null) return
    const release = (): void => {
      anchored.current = false
    }
    node.addEventListener('wheel', release, { passive: true })
    node.addEventListener('touchmove', release, { passive: true })
    const observer = new ResizeObserver(() => align.current())
    observer.observe(inner)
    observer.observe(node)
    return () => {
      node.removeEventListener('wheel', release)
      node.removeEventListener('touchmove', release)
      observer.disconnect()
    }
  }, [])

  const css = boxCss({ flex: 1, overflow: 'hidden', ...layout }, style, isUserInteractionEnabled)
  css.overflowX = horizontal ? 'auto' : 'hidden'
  css.overflowY = horizontal ? 'hidden' : 'auto'
  const inner: CSSProperties = {
    flexDirection: horizontal ? 'row' : 'column',
    paddingTop: contentPadding?.top,
    paddingBottom: contentPadding?.bottom,
    paddingLeft: contentPadding?.left,
    paddingRight: contentPadding?.right,
  }
  if (horizontal) {
    inner.width = 'max-content'
    inner.minWidth = '100%'
    inner.height = '100%'
  }
  return (
    <div ref={el} className="nv ns" style={css}>
      <div ref={content} className="nv" style={inner}>
        {snapshot.entries.map((entry, index) => (
          <ListCell key={entry.id} entry={entry} index={index} renderers={renderers} horizontal={horizontal} />
        ))}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ root context, insets, keyboard, appearance

export type EdgeInsets = { top: number; right: number; bottom: number; left: number }

/** What `useRootContext()` returns: the part of a native view controller the app reads. */
export type Controller = {
  view: { getFrame(): Frame; safeAreaInsets: EdgeInsets }
  readonly keyboardInset: number
  addOnKeyboardInsetChangedListener(listener: () => void): { remove(): void }
  addOnSafeAreaInsetsChangedListener(listener: () => void): { remove(): void }
  addOnSizeChangedListener(listener: (size: { width: number; height: number }) => void): { remove(): void }
}

export function makeController(insets: EdgeInsets, size: () => { width: number; height: number } = () => ({ width: device.width, height: device.height })): Controller {
  return {
    view: {
      getFrame: () => ({ x: 0, y: 0, ...size() }),
      safeAreaInsets: insets,
    },
    get keyboardInset() {
      return keyboardInset()
    },
    addOnKeyboardInsetChangedListener: (listener) => ({ remove: subscribeEnv(listener) }),
    addOnSafeAreaInsetsChangedListener: () => ({ remove: () => undefined }),
    addOnSizeChangedListener: () => ({ remove: () => undefined }),
  }
}

export const screenController = makeController({ top: device.insetTop, right: 0, bottom: device.insetBottom, left: 0 })

const RootContext = createContext<Controller | undefined>(undefined)
export const ViewControllerContext = RootContext

export function useRootContext(): Controller {
  const context = useContext(RootContext)
  if (context === undefined) throw new Error('This hook must be used inside a NitroUI root created by renderRoot().')
  return context
}

export function useSafeAreaInsets(): EdgeInsets {
  return useRootContext().view.safeAreaInsets
}

export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribeEnv, keyboardInset)
}

export const Keyboard = {
  /** Puts the simulated keyboard away: blurs the field, and turns a forced keyboard (`kb=1`) off. */
  dismiss(options?: { animated?: boolean; keepFocus?: boolean }): Promise<void> {
    if (options?.keepFocus !== true) {
      const active = document.activeElement
      if (active instanceof HTMLElement && active !== document.body) active.blur()
      setFocusedField(undefined)
    }
    if (getKeyboardMode() === 'on') setKeyboardMode('auto')
    return Promise.resolve()
  },
}

export type ColorSchemeName = 'light' | 'dark'

export const Appearance = {
  getColorScheme(): ColorSchemeName {
    return getScheme()
  },
  addOnColorSchemeChangedListener(listener: (scheme: ColorSchemeName) => void): { remove(): void } {
    let last = getScheme()
    return {
      remove: subscribeEnv(() => {
        const next = getScheme()
        if (next === last) return
        last = next
        listener(next)
      }),
    }
  },
  setColorScheme(scheme: 'auto' | 'light' | 'dark'): void {
    setSchemeOverride(scheme)
  },
}

export function useColorScheme(): ColorSchemeName {
  return useSyncExternalStore(subscribeEnv, getScheme)
}

// ------------------------------------------------------------------ registerApp

const BASE_CSS = `
html, body { margin: 0; padding: 0; background: #1b1b1b; }
#phone { position: relative; overflow: hidden; background: #ffffff; }
#app { position: absolute; inset: 0; display: flex; flex-direction: column; }
.nv, .nt { box-sizing: border-box; position: relative; display: flex; flex-direction: column; align-items: stretch; align-content: flex-start; flex-shrink: 0; min-width: 0; min-height: 0; margin: 0; padding: 0; border: 0 solid #000; }
.nt { display: block; white-space: pre-wrap; overflow-wrap: break-word; max-width: 100%; cursor: default; user-select: none; -webkit-user-select: none; -webkit-font-smoothing: antialiased; font-kerning: normal; }
.nt1 { white-space: pre; overflow: hidden; }
.ntn { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
.ns { scrollbar-width: none; overscroll-behavior: contain; }
.ns::-webkit-scrollbar { display: none; }
.nlc { flex-shrink: 0; }
`

export type FontAsset = string

let mounted = false

/** Mounts the app in the phone frame once the app's fonts are in. */
export function registerApp(App: ComponentType): void {
  if (mounted) return
  mounted = true
  const sheet = document.createElement('style')
  sheet.textContent = BASE_CSS
  document.head.appendChild(sheet)
  const phone = document.getElementById('phone') as HTMLElement
  phone.style.width = `${device.width}px`
  phone.style.height = `${device.height}px`
  const fonts = [...document.fonts].map((face) => face.load().catch(() => undefined))
  void Promise.all(fonts).then(() => {
    const root = createRoot(phone)
    root.render(
      <>
        <div id="app">
          <RootContext.Provider value={screenController}>{createElement(App)}</RootContext.Provider>
        </div>
        <DeviceChrome />
      </>,
    )
    ;(globalThis as { __ferroMounted?: boolean }).__ferroMounted = true
  })
}

/** Not part of NitroUI: lets the preview's own chrome sit inside a root. */
export function PreviewRoot({ controller, children }: { controller: Controller; children: ReactNode }) {
  return <RootContext.Provider value={controller}>{children}</RootContext.Provider>
}

export function useControllerMemo(insets: EdgeInsets): Controller {
  return useMemo(() => makeController(insets), [insets.top, insets.bottom, insets.left, insets.right])
}
