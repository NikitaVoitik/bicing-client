// What the phone itself draws over the app: status bar, home indicator and the software keyboard. All of it is a
// drawing. The keyboard has the right height for an iPhone 13 and takes no input (type into the field itself).
import { useSyncExternalStore, type CSSProperties } from 'react'
import { device, getFocusedField, getScheme, isStatusBarLight, keyboardHeight, subscribeEnv } from './env'

const SYSTEM = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

function useEnv<T>(read: () => T): T {
  return useSyncExternalStore(subscribeEnv, read)
}

function StatusBar() {
  const dark = useEnv(getScheme) === 'dark'
  const light = useEnv(isStatusBarLight)
  const color = dark || light ? '#ffffff' : '#000000'
  if (device.insetTop <= 0) return null
  const row: CSSProperties = { position: 'absolute', left: 0, right: 0, top: 0, height: device.insetTop, pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 30px 0 34px', boxSizing: 'border-box', color: color, fontFamily: SYSTEM, fontWeight: 600, fontSize: 16, zIndex: 50 }
  return (
    <div style={row} data-chrome="status-bar">
      <span>9:41</span>
      <svg width="68" height="14" viewBox="0 0 68 14" fill={color}>
        <rect x="0" y="9" width="3" height="4" rx="0.8" />
        <rect x="5" y="6.5" width="3" height="6.5" rx="0.8" />
        <rect x="10" y="4" width="3" height="9" rx="0.8" />
        <rect x="15" y="1.5" width="3" height="11.5" rx="0.8" />
        <path d="M31 2.6a9 9 0 0 1 6.5 2.7l-1.2 1.3a7.3 7.3 0 0 0-10.6 0l-1.2-1.3A9 9 0 0 1 31 2.6z" />
        <path d="M31 6.3a5.4 5.4 0 0 1 3.9 1.6l-1.2 1.3a3.7 3.7 0 0 0-5.4 0l-1.2-1.3A5.4 5.4 0 0 1 31 6.3z" />
        <path d="M31 10l1.7 1.7L31 13.4l-1.7-1.7z" />
        <rect x="43.5" y="1.5" width="21" height="11" rx="3" fill="none" stroke={color} strokeOpacity="0.4" />
        <rect x="45" y="3" width="18" height="8" rx="1.8" />
        <rect x="65.5" y="5" width="1.5" height="4" rx="0.7" fillOpacity="0.4" />
      </svg>
    </div>
  )
}

const LETTER_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫']

function Keyboard() {
  const height = useEnv(keyboardHeight)
  const field = useEnv(getFocusedField)
  const scheme = useEnv(getScheme)
  if (height <= 0) return null
  const appearance = field?.appearance === 'dark' || field?.appearance === 'light' ? field.appearance : scheme
  const dark = appearance === 'dark'
  const plate = dark ? '#2b2b2d' : '#d1d3d9'
  const key = dark ? '#6b6b6f' : '#ffffff'
  const dim = dark ? '#48484b' : '#abb0bb'
  const ink = dark ? '#ffffff' : '#000000'
  const pad = field !== undefined && (field.keyboard === 'decimal' || field.keyboard === 'number' || field.keyboard === 'numeric' || field.keyboard === 'phone')
  const doneBar = pad && field?.doneBar === true && device.platform === 'ios'
  const base: CSSProperties = { position: 'absolute', left: 0, right: 0, bottom: 0, height: height, background: plate, zIndex: 40, fontFamily: SYSTEM, color: ink, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', userSelect: 'none' }
  const cap: CSSProperties = { background: key, borderRadius: 5, boxShadow: '0 1px 0 rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }
  // A press on the drawing must not take the focus from the field.
  const keep = (event: { preventDefault(): void }): void => event.preventDefault()
  if (pad) {
    return (
      <div style={base} data-chrome="keyboard" data-keyboard="pad" onMouseDown={keep}>
        {doneBar ? (
          <div style={{ height: 44, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', padding: '0 16px', fontSize: 17, fontWeight: 600, color: dark ? '#0a84ff' : '#007aff', background: dark ? '#1c1c1e' : '#f7f7f7', boxSizing: 'border-box' }}>Done</div>
        ) : null}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7, padding: '6px 6px 0', flex: '0 0 auto' }}>
          {PAD_KEYS.map((label) => (
            <div key={label} style={{ ...cap, height: 46.5, fontSize: 25, background: label === ',' || label === '⌫' ? 'transparent' : key, boxShadow: label === ',' || label === '⌫' ? 'none' : cap.boxShadow }}>
              {label}
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div style={base} data-chrome="keyboard" data-keyboard="letters" onMouseDown={keep}>
      <div style={{ height: 45, display: 'flex', alignItems: 'center', justifyContent: 'space-around', fontSize: 16, opacity: 0.75 }}>
        <span>I</span>
        <span style={{ opacity: 0.4 }}>|</span>
        <span>The</span>
        <span style={{ opacity: 0.4 }}>|</span>
        <span>I’m</span>
      </div>
      {LETTER_ROWS.map((row, index) => (
        <div key={row} style={{ display: 'flex', justifyContent: 'center', gap: 6, padding: index === 1 ? '0 22px' : '0 3px', marginBottom: 12, height: 42 }}>
          {index === 2 ? <div style={{ ...cap, background: dim, width: 44, marginRight: 8, fontSize: 18 }}>⇧</div> : null}
          {row.split('').map((letter) => (
            <div key={letter} style={{ ...cap, flex: index === 2 ? '0 0 32.5px' : 1, fontSize: 22.5 }}>
              {letter}
            </div>
          ))}
          {index === 2 ? <div style={{ ...cap, background: dim, width: 44, marginLeft: 8, fontSize: 18 }}>⌫</div> : null}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6, padding: '0 3px', height: 42 }}>
        <div style={{ ...cap, background: dim, width: 91, fontSize: 16 }}>123</div>
        <div style={{ ...cap, flex: 1, fontSize: 16 }}>space</div>
        <div style={{ ...cap, background: dim, width: 91, fontSize: 16 }}>return</div>
      </div>
    </div>
  )
}

function HomeIndicator() {
  const dark = useEnv(getScheme) === 'dark'
  const light = useEnv(isStatusBarLight)
  const keyboard = useEnv(keyboardHeight) > 0
  if (device.insetBottom <= 0) return null
  const color = keyboard ? (dark ? '#ffffff' : '#000000') : dark || light ? '#ffffff' : '#000000'
  return <div data-chrome="home-indicator" style={{ position: 'absolute', left: '50%', bottom: 8, width: 134, height: 5, marginLeft: -67, borderRadius: 3, background: color, pointerEvents: 'none', zIndex: 60 }} />
}

export function DeviceChrome() {
  return (
    <>
      <StatusBar />
      <Keyboard />
      <HomeIndicator />
    </>
  )
}
