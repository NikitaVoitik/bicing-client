// The simulated device: size, safe areas, colour scheme, keyboard, platform. Everything the shims need to know
// about "the phone" lives here, read once from the page URL and changed at run time by the shims and by capture.ts.

export type Scheme = 'light' | 'dark'
export type KeyboardMode = 'auto' | 'on' | 'off'
export type FocusedField = { keyboard: string; doneBar: boolean; appearance: Scheme | 'auto' }

const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '')

function num(name: string, fallback: number): number {
  const raw = params.get(name)
  const value = raw === null ? NaN : Number(raw)
  return Number.isFinite(value) ? value : fallback
}

/** iPhone 13: 390 × 844 pt, status bar 47, home indicator 34. */
export const device = {
  width: num('w', 390),
  height: num('h', 844),
  insetTop: num('top', 47),
  insetBottom: num('bottom', 34),
  platform: (params.get('platform') === 'android' ? 'android' : 'ios') as 'ios' | 'android',
  fontScale: num('textScale', 1),
  /** 0 turns every native animation into an instant change (captures). */
  animations: params.get('anim') !== '0',
}

/** Software keyboard heights on an iPhone 13, home-indicator area included. */
const KEYBOARD_FULL = 336 // letters with the QuickType bar
const KEYBOARD_PAD = 260 // number and decimal pads
const DONE_BAR = 44

type Listener = () => void
const listeners = new Set<Listener>()
function emit(): void {
  for (const listener of [...listeners]) listener()
}
export function subscribeEnv(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// ---- colour scheme ----

let systemScheme: Scheme = params.get('theme') === 'dark' ? 'dark' : 'light'
let override: Scheme | 'auto' = 'auto'

export function getScheme(): Scheme {
  return override === 'auto' ? systemScheme : override
}
export function setSchemeOverride(next: Scheme | 'auto'): void {
  if (override === next) return
  override = next
  emit()
}
export function setSystemScheme(next: Scheme): void {
  if (systemScheme === next) return
  systemScheme = next
  emit()
}

// ---- keyboard ----

let keyboardMode: KeyboardMode = params.get('kb') === '1' ? 'on' : params.get('kb') === '0' ? 'off' : 'auto'
let focused: FocusedField | undefined

export function setFocusedField(field: FocusedField | undefined): void {
  focused = field
  emit()
}
export function getFocusedField(): FocusedField | undefined {
  return focused
}
export function setKeyboardMode(mode: KeyboardMode): void {
  keyboardMode = mode
  emit()
}
export function getKeyboardMode(): KeyboardMode {
  return keyboardMode
}

/** Height of the keyboard from the bottom of the screen, 0 when it is down. */
export function keyboardHeight(): number {
  if (keyboardMode === 'off') return 0
  if (focused === undefined) return keyboardMode === 'on' ? KEYBOARD_FULL : 0
  const pad = focused.keyboard === 'decimal' || focused.keyboard === 'number' || focused.keyboard === 'numeric' || focused.keyboard === 'phone'
  if (pad) return KEYBOARD_PAD + (focused.doneBar && device.platform === 'ios' ? DONE_BAR : 0)
  return KEYBOARD_FULL
}

/** What `useKeyboardInset()` returns: the part of the keyboard above the bottom safe area. */
export function keyboardInset(): number {
  const height = keyboardHeight()
  return height > 0 ? Math.max(0, height - device.insetBottom) : 0
}

// ---- status bar ----

let statusBarLight = false
export function setStatusBarLight(on: boolean): void {
  if (statusBarLight === on) return
  statusBarLight = on
  emit()
}
export function isStatusBarLight(): boolean {
  return statusBarLight
}

// ---- seed handed over by the server in the page ----

export type Seed = { persona: string; stores: Record<string, Record<string, string | number | boolean>>; vault: Record<string, string>; net: 'offline' | 'staging'; note?: string }
export const seed: Seed = (globalThis as { __FERRO_SEED__?: Seed }).__FERRO_SEED__ ?? { persona: 'none', stores: {}, vault: {}, net: 'offline' }

export const urlParams = params
