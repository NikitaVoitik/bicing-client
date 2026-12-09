// The preview bundle's entry: the network rule first, then the app itself, then the starting route.
import './shim/net'
import '../src/index'
import { setTab } from '../src/shell/tabs'
import { urlParams } from './shim/env'

type Nav = { push(name: string, params?: object): void; back(): void; routes(): string[]; ready(): boolean }
const nav = (globalThis as unknown as { __ferroNav: Nav }).__ferroNav

function open(route: string, params: object | undefined): void {
  const key = route.toLowerCase()
  if (key === 'map' || key === '') return setTab('Map')
  if (key === 'favourites') return setTab('Favourites')
  if (key === 'account') return setTab('Account')
  if (key === 'station') {
    setTab('Map')
    return nav.push('Station', params ?? { id: '1' })
  }
  nav.push(route, params)
}

const waiting = setInterval(() => {
  if ((globalThis as { __ferroMounted?: boolean }).__ferroMounted !== true || nav.ready() === false) return
  clearInterval(waiting)
  const raw = urlParams.get('params')
  try {
    open(urlParams.get('route') ?? 'map', raw !== null && raw !== '' ? (JSON.parse(raw) as object) : undefined)
  } finally {
    ;(globalThis as { __ferroReady?: boolean }).__ferroReady = true
  }
}, 20)
