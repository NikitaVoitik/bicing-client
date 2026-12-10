import { useEffect, useRef, useState, type ReactNode } from 'react'
import { View, useSafeAreaInsets } from 'nitro-ui-renderer'
import { useNavigation } from 'nitro-ui-navigation'
import { Linking } from 'nitro-ui-core'
import { Device, Scanner, type ScannerState } from 'app-bicingkit'
import { unlockBike, type UnlockResult } from '../../api/pbsc'
import { useSession } from '../../api/session'
import { getLocation, locate } from '../../data/location'
import { checkRideNow, useRide } from '../../data/ride'
import { parseBikeCode } from '../../lib/bikeCode'
import type { LatLon } from '../../lib/geo'
import { useNav } from '../../nav'
import { gutter, radius, useTheme } from '../../theme'
import { Button, RoundButton, Spinner } from '../../ui/Basics'
import { Icon } from '../../ui/Icon'
import { Input } from '../../ui/Input'
import { Pressable } from '../../ui/Pressable'
import { Screen } from '../../ui/Screen'
import { toast } from '../../ui/Toast'
import { Txt } from '../../ui/Txt'

/** How often to look for the ride after the unlock was sent, and for how long. */
const RIDE_CHECK_MS = 2000
const RIDE_WAIT_MS = 60 * 1000
/** A position this recent is used as it is; an older one is read again first. */
const FRESH_MS = 30 * 1000
/** How long "not a Bicing code" stays over the camera. */
const HINT_MS = 3500

type Phase =
  | { kind: 'scan' }
  | { kind: 'type' }
  | { kind: 'sending'; bikeId: string; step: 'locating' | 'sending' }
  /** Bicing passed the request on; waiting for the ride to show up. */
  | { kind: 'waiting'; bikeId: string; since: number }
  /** Sent, but no ride showed up in time. */
  | { kind: 'unconfirmed'; bikeId: string }
  | { kind: 'failed'; bikeId?: string; title: string; body: string; settings?: boolean; retry: boolean }

/** What the owner reads when Bicing did not take the request. */
function failure(bikeId: string, result: Exclude<UnlockResult, { ok: true }>): Phase {
  if (result.kind === 'refused') return { kind: 'failed', bikeId: bikeId, title: 'Bicing didn’t unlock it', body: `${result.message} (${result.code})`, retry: true }
  if (result.kind === 'http' && result.status === 401) return { kind: 'failed', bikeId: bikeId, title: 'Log in again', body: 'Your SMOU session ended. Log in on the Account tab, then scan again.', retry: false }
  if (result.kind === 'http') return { kind: 'failed', bikeId: bikeId, title: 'Bicing had a problem', body: `${result.message}. Nothing was unlocked.`, retry: true }
  if (result.timedOut) return { kind: 'failed', bikeId: bikeId, title: 'No answer from Bicing', body: 'The request may still reach the bike. Check whether it unlocked before you try again.', retry: true }
  return { kind: 'failed', bikeId: bikeId, title: 'No connection', body: 'Nothing was sent. Check your connection and try again.', retry: true }
}

/**
 * Unlock a bike: the camera reads the QR code on the bike, or the owner types the code under it. The unlock goes out
 * with the phone's position (read as the screen opens, so it is ready), then the ride is looked for every 2 s: when it
 * shows up the screen closes.
 */
export function UnlockScreen() {
  const nav = useNav()
  const navigation = useNavigation()
  const session = useSession()
  const ride = useRide()
  const [phase, setPhase] = useState<Phase>({ kind: 'scan' })
  const [camera, setCamera] = useState<ScannerState>('starting')
  const [torch, setTorch] = useState(false)
  const [focused, setFocused] = useState(() => navigation.isFocused())
  const [hint, setHint] = useState<string | undefined>(undefined)
  const typed = useRef('')
  const [canSubmit, setCanSubmit] = useState(false)
  const [typeError, setTypeError] = useState<string | undefined>(undefined)
  const position = useRef<Promise<LatLon | undefined> | undefined>(undefined)
  const busy = useRef(false)
  const riding = ride.open !== undefined
  const wasRiding = useRef(riding)

  useEffect(() => {
    const offFocus = navigation.addListener('focus', () => setFocused(true))
    const offBlur = navigation.addListener('blur', () => setFocused(false))
    return () => {
      offFocus()
      offBlur()
    }
  }, [navigation])

  // The position takes a moment, especially the first time: start reading it now.
  useEffect(() => {
    position.current = locate()
  }, [])

  // The ride showing up is the only sign the bike opened.
  useEffect(() => {
    const before = wasRiding.current
    wasRiding.current = riding
    if (riding && before === false && (phase.kind === 'waiting' || phase.kind === 'unconfirmed' || phase.kind === 'sending')) {
      Device.hapticImpact(2)
      toast('Ride started')
      nav.goBack()
    }
  }, [riding, phase.kind, nav])

  const waiting = phase.kind === 'waiting'
  useEffect(() => {
    if (waiting === false) return
    void checkRideNow()
    const poll = setInterval(() => void checkRideNow(), RIDE_CHECK_MS)
    const giveUp = setTimeout(() => setPhase((current) => (current.kind === 'waiting' ? { kind: 'unconfirmed', bikeId: current.bikeId } : current)), RIDE_WAIT_MS)
    return () => {
      clearInterval(poll)
      clearTimeout(giveUp)
    }
  }, [waiting])

  useEffect(() => {
    if (hint === undefined) return
    const timer = setTimeout(() => setHint(undefined), HINT_MS)
    return () => clearTimeout(timer)
  }, [hint])

  /** A position from the last 30 s, read now if there is none; an older one rather than none at all. */
  const where = async (): Promise<LatLon | undefined> => {
    const fresh = (): LatLon | undefined => {
      const known = getLocation().position
      return known !== undefined && Date.now() - known.at < FRESH_MS ? known : undefined
    }
    const pending = position.current
    position.current = undefined
    if (pending !== undefined) await pending
    return fresh() ?? (await locate()) ?? getLocation().position
  }

  const unlock = async (bikeId: string): Promise<void> => {
    if (busy.current) return
    busy.current = true
    setTorch(false)
    try {
      setPhase({ kind: 'sending', bikeId: bikeId, step: 'locating' })
      const at = await where()
      if (at === undefined) {
        setPhase({ kind: 'failed', bikeId: bikeId, title: 'Bicing needs your location', body: 'It checks that you are at the bike before it unlocks it. Allow location for Bicing in Settings.', settings: true, retry: true })
        return
      }
      setPhase({ kind: 'sending', bikeId: bikeId, step: 'sending' })
      const result = await unlockBike(bikeId, at)
      if (result.ok) setPhase({ kind: 'waiting', bikeId: bikeId, since: Date.now() })
      else {
        Device.hapticImpact(2)
        setPhase(failure(bikeId, result))
      }
    } finally {
      busy.current = false
    }
  }

  const onCode = (text: string): void => {
    if (phase.kind !== 'scan' || busy.current) return
    const bikeId = parseBikeCode(text)
    if (bikeId === undefined) {
      Device.hapticSelection()
      setHint(text.length > 48 ? `${text.slice(0, 48)}…` : text)
      return
    }
    Device.hapticImpact(1)
    void unlock(bikeId)
  }

  const submitTyped = (): void => {
    const bikeId = parseBikeCode(typed.current)
    if (bikeId === undefined) {
      setTypeError('That isn’t a bike code. It’s the letters and digits under the QR code.')
      return
    }
    setTypeError(undefined)
    void unlock(bikeId)
  }

  if (phase.kind === 'type') {
    return (
      <Screen
        title="Bike code"
        back
        onBack={() => setPhase({ kind: 'scan' })}
        footer={<Button label="Unlock" icon="lock" disabled={canSubmit === false} onPress={submitTyped} />}
      >
        <Txt size={15} tone="text2" lineHeight={21} layout={{ marginTop: 8, marginBottom: 16 }}>
          {'Type the code printed under the QR code on the bike.'}
        </Txt>
        <Input
          label="Code"
          placeholder="e.g. bf49a57dd6"
          keyboard="code"
          returnKey="go"
          error={typeError}
          defaultValue={typed.current}
          onChangeText={(text) => {
            typed.current = text
            setCanSubmit(text.trim() !== '')
            if (typeError !== undefined) setTypeError(undefined)
          }}
          onSubmit={submitTyped}
        />
      </Screen>
    )
  }

  const scanning = phase.kind === 'scan' && session !== undefined && riding === false
  return (
    <View layout={{ flex: 1 }} style={{ background: '#000000' }}>
      <Scanner active={scanning && focused} torch={torch} onCode={onCode} onState={setCamera} layout={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      <Viewfinder hint={phase.kind === 'scan' ? hint : undefined} dim={scanning === false || camera === 'denied' || camera === 'unavailable'} />
      <TopBar onClose={() => nav.goBack()} />
      <Bottom>
        {session === undefined ? (
          <Card icon="user" title="Log in to unlock bikes" body="Unlocking uses your SMOU account.">
            <Button label="Log in" onPress={() => nav.push('Login')} />
          </Card>
        ) : riding && phase.kind === 'scan' ? (
          <Card icon="bike" title="You’re on a ride" body="Bicing allows one bike at a time. Dock this one to end the ride first.">
            <Button label="Close" kind="ghost" onPress={() => nav.goBack()} />
          </Card>
        ) : phase.kind === 'scan' ? (
          camera === 'denied' || camera === 'unavailable' ? (
            <Card icon="scan" title={camera === 'denied' ? 'Camera access is off' : 'No camera'} body={camera === 'denied' ? 'Allow the camera in Settings to scan, or type the code under the QR code.' : 'Type the code under the QR code instead.'}>
              <Button label="Type the code" onPress={() => setPhase({ kind: 'type' })} />
              {camera === 'denied' ? <Button label="Open Settings" kind="ghost" onPress={() => void Linking.openURL('app-settings:')} /> : null}
            </Card>
          ) : (
            <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
              <RoundButton name="torch" size={56} fill={torch ? '#FFFFFF' : '#FFFFFF2E'} border={torch ? '#FFFFFF' : '#FFFFFF40'} color={torch ? '#000000' : '#FFFFFF'} onPress={() => setTorch((value) => value === false)} />
              <Pressable onPress={() => setPhase({ kind: 'type' })} haptic="selection" layout={{ height: 56, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1 }} style={{ background: '#FFFFFF2E', borderColor: '#FFFFFF40', cornerRadius: 28 }}>
                <Txt size={16} weight="semibold" color="#FFFFFF" lines={1}>
                  {'Type the code'}
                </Txt>
              </Pressable>
            </View>
          )
        ) : phase.kind === 'sending' ? (
          <Card spinner title={`Unlocking ${phase.bikeId}`} body={phase.step === 'locating' ? 'Finding where you are' : 'Asking Bicing to unlock the bike'} />
        ) : phase.kind === 'waiting' ? (
          <Card spinner title="Unlock sent" body="Take the bike once it unlocks. This closes when the ride starts.">
            <Button label="Close" kind="ghost" onPress={() => nav.goBack()} />
          </Card>
        ) : phase.kind === 'unconfirmed' ? (
          <Card icon="info" title="No ride yet" body="Bicing took the request, but no ride has shown up. If the bike unlocked, ride on. If not, try again.">
            <Button label="Try again" onPress={() => void unlock(phase.bikeId)} />
            <Button label="Done" kind="ghost" onPress={() => nav.goBack()} />
          </Card>
        ) : (
          <Card icon="info" bad title={phase.title} body={phase.body}>
            {phase.settings === true ? <Button label="Open Settings" onPress={() => void Linking.openURL('app-settings:')} /> : null}
            {phase.retry && phase.bikeId !== undefined ? <Button label="Try again" kind={phase.settings === true ? 'ghost' : 'primary'} onPress={() => void unlock(phase.bikeId as string)} /> : null}
            <Button label="Scan another bike" kind="ghost" onPress={() => setPhase({ kind: 'scan' })} />
          </Card>
        )}
      </Bottom>
    </View>
  )
}

/** Title and close, white over the camera. */
function TopBar({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets()
  // Inside a sheet the top inset is zero; keep clear of the grabber.
  const top = insets.top < 20 ? 18 : insets.top + 8
  return (
    <View layout={{ position: 'absolute', left: gutter, right: gutter, top: top, flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <View layout={{ flex: 1, gap: 2 }}>
        <Txt size={28} serif color="#FFFFFF" lines={1}>
          {'Unlock a bike'}
        </Txt>
        <Txt size={14.5} color="#FFFFFF" style={{ opacity: 0.85 }}>
          {'Point the camera at the QR code on the bike'}
        </Txt>
      </View>
      <RoundButton name="close" fill="#FFFFFF2E" border="#FFFFFF40" color="#FFFFFF" onPress={onClose} />
    </View>
  )
}

/** The square the code goes in, and under it what a code that is not a bike said. */
function Viewfinder({ hint, dim }: { hint: string | undefined; dim: boolean }) {
  return (
    <View isUserInteractionEnabled={false} layout={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, paddingHorizontal: gutter, alignItems: 'center', justifyContent: 'center', gap: 16 }} style={{ background: dim ? '#00000099' : undefined }}>
      <View layout={{ height: 76 }} />
      {/* Only while the camera is reading: behind a card it would look like it still is. */}
      <View layout={{ width: 248, height: 248, borderWidth: 3 }} style={{ borderColor: '#FFFFFF', cornerRadius: 34, cornerCurve: 'continuous', opacity: dim ? 0 : 1 }} />
      <View layout={{ height: 76, alignItems: 'center', justifyContent: 'flex-start' }}>
        {hint !== undefined ? (
          <View layout={{ paddingHorizontal: 14, paddingVertical: 9, maxWidth: 320 }} style={{ background: '#000000B3', cornerRadius: radius.md }}>
            <Txt size={14} weight="semibold" color="#FFFFFF" align="center">
              {'Not a Bicing bike code'}
            </Txt>
            <Txt size={12.5} color="#FFFFFF" align="center" lines={2} style={{ opacity: 0.75 }}>
              {hint}
            </Txt>
          </View>
        ) : null}
      </View>
    </View>
  )
}

function Bottom({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return <View layout={{ position: 'absolute', left: gutter, right: gutter, bottom: Math.max(insets.bottom, 16) + 16 }}>{children}</View>
}

/** What is happening, on a card over the camera, with its actions under it. */
function Card({ title, body, icon, spinner = false, bad = false, children }: { title: string; body: string; icon?: 'info' | 'scan' | 'user' | 'bike'; spinner?: boolean; bad?: boolean; children?: ReactNode }) {
  const theme = useTheme()
  return (
    <View layout={{ padding: 18, gap: 14 }} style={{ background: theme.bg, cornerRadius: radius.card + 6, cornerCurve: 'continuous' }}>
      <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View layout={{ width: 24, height: 24, marginTop: 1, alignItems: 'center', justifyContent: 'center' }}>
          {spinner ? <Spinner size={20} /> : icon !== undefined ? <Icon name={icon} size={22} color={bad ? theme.badText : theme.text} /> : null}
        </View>
        <View layout={{ flex: 1, gap: 3 }}>
          <Txt size={17} weight="semibold" color={bad ? theme.badText : theme.text}>
            {title}
          </Txt>
          <Txt size={14.5} tone="text2" lineHeight={20}>
            {body}
          </Txt>
        </View>
      </View>
      {children !== undefined ? <View layout={{ gap: 4 }}>{children}</View> : null}
    </View>
  )
}
