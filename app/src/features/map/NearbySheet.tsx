import { useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { GestureRecognizerState, PanGestureRecognizer, ScrollView, ScrollViewContent, TapGestureRecognizer, View, type ScrollEvent, type ViewRef } from 'nitro-ui-renderer'
import { locate, useLocation } from '../../data/location'
import { useArrivalPredictions } from '../../data/predictions'
import type { Prefs } from '../../data/prefs'
import { forecastPercent, rankBestBet, rankNearest, verdict, type BikeType, type Ranked } from '../../data/ranking'
import { useStations } from '../../data/stations'
import { distance, stationName } from '../../lib/format'
import { gutter, radius, useTheme, type Theme } from '../../theme'
import { Button, Segmented } from '../../ui/Basics'
import { Icon } from '../../ui/Icon'
import { Pressable } from '../../ui/Pressable'
import { Txt } from '../../ui/Txt'
import { countColor } from './pins'

export type SheetList = 'bestbet' | 'nearest'
/** Collapsed shows the header alone; half is where the sheet rests; full reaches the map controls. */
export type Detent = 'collapsed' | 'half' | 'full'

/** The header: grabber, segmented control and the line under it. Always visible, and the part that drags. */
export const SHEET_HEADER = 112

const TYPE_WORDS: Record<BikeType, { one: string; many: string }> = {
  any: { one: 'bike', many: 'bikes' },
  ebike: { one: 'e-bike', many: 'e-bikes' },
  mechanical: { one: 'mechanical bike', many: 'mechanical bikes' },
}

export function typeWord(type: BikeType, count: number): string {
  return count === 1 ? TYPE_WORDS[type].one : TYPE_WORDS[type].many
}

/** How far up each detent shows the sheet, in points, for a sheet that can be at most `full` tall. */
export function detentHeight(detent: Detent, full: number): number {
  if (detent === 'collapsed') return SHEET_HEADER
  if (detent === 'half') return Math.min(full, Math.max(SHEET_HEADER + 160, Math.round(full * 0.52)))
  return full
}

type Props = {
  /** The tallest the sheet may be (from its bottom edge to just under the map controls). */
  full: number
  /** How much of the screen's bottom the tab bar and banners cover: the sheet runs under them. */
  bottom: number
  /** A view that does not move with the sheet, to measure drags in. */
  frame: RefObject<ViewRef | null>
  list: SheetList
  detent: Detent
  onList: (list: SheetList) => void
  onDetent: (detent: Detent) => void
  prefs: Prefs
  /** The station picked from a list (highlighted). */
  selectedId: string | undefined
  /** A row was tapped: centre the map on it and select it. */
  onPick: (row: Ranked) => void
  /** A picked row was tapped again: open its station sheet. */
  onOpen: (id: string) => void
  active: boolean
  now: number
}

/**
 * A sheet over the map with two lists: Best bet (the stations most likely to still have the owner's bike type when they
 * walk there, within the walking limit) and Nearest (by distance). It is drawn in JavaScript rather than as a native
 * page sheet so the map above it stays live and the tab bar stays below it. Dragging moves the native view directly;
 * React only hears the detent it settles on. The header and, below full height, the list drag it.
 */
export function NearbySheet({ full, bottom, frame, list, detent, onList, onDetent, prefs, selectedId, onPick, onOpen, active, now }: Props) {
  const theme = useTheme()
  const sheet = useRef<ViewRef>(null)
  const offset = (d: Detent): number => full - detentHeight(d, full)
  const current = useRef(offset(detent))
  const latest = useRef({ detent: detent, full: full, onDetent: onDetent })
  latest.current = { detent: detent, full: full, onDetent: onDetent }

  // Settles the sheet on its detent whenever the detent or the room changes (a drag already left it there).
  useLayoutEffect(() => {
    const view = sheet.current
    if (view === null) return
    const target = offset(detent)
    if (Math.abs(current.current - target) < 0.5) {
      view.setTranslation(0, target, 0)
      return
    }
    current.current = target
    view.animateSpring(0.35, 0.92, () => view.setTranslation(0, target, 0)).startAnimation()
  }, [detent, full])

  // The list's scroll position, for the list's drag at full height.
  const scrollTop = useRef(0)
  const onScroll = useMemo(() => (event: ScrollEvent) => {
    scrollTop.current = event.contentOffset.y
  }, [])

  /** A drag that moves the sheet with the finger and lets go on the detent the flick points at. */
  const sheetPan = (): PanGestureRecognizer => {
    const recognizer = new PanGestureRecognizer()
    let start = 0
    recognizer.onPan = (gesture) => {
      const view = sheet.current
      const reference = frame.current
      if (view === null || reference === null) return
      const { full: room } = latest.current
      const highest = 0
      const lowest = room - SHEET_HEADER
      if (gesture.state === GestureRecognizerState.Began) {
        start = current.current
        return
      }
      const moved = gesture.translation(reference as never).y
      if (gesture.state === GestureRecognizerState.Changed) {
        // Past either end the sheet moves at a third of the finger, like a native sheet.
        let next = start + moved
        if (next < highest) next = highest + (next - highest) / 3
        if (next > lowest) next = lowest + (next - lowest) / 3
        current.current = next
        view.setTranslation(0, next, 0)
        return
      }
      if (gesture.state !== GestureRecognizerState.Ended && gesture.state !== GestureRecognizerState.Cancelled) return
      const velocity = gesture.velocity(reference as never).y
      // Where the flick would carry it, then the nearest detent to that.
      const projected = start + moved + velocity * 0.18
      const detents: Detent[] = ['full', 'half', 'collapsed']
      let best: Detent = 'half'
      let bestGap = Infinity
      for (const candidate of detents) {
        const gap = Math.abs(room - detentHeight(candidate, room) - projected)
        if (gap < bestGap) {
          best = candidate
          bestGap = gap
        }
      }
      const target = room - detentHeight(best, room)
      current.current = target
      view.animateSpring(0.35, 0.92, () => view.setTranslation(0, target, 0)).startAnimation()
      if (best !== latest.current.detent) latest.current.onDetent(best)
    }
    return recognizer
  }

  // The header always drags the sheet.
  const pan = useMemo(sheetPan, [])

  /**
   * The list drags the sheet too, as in Maps: below full height every vertical drag moves the sheet (the list cannot
   * scroll there, see `listLayout`); at full height the list scrolls, and a pull down with the list at its top takes
   * the sheet down. One on the rows and one on the list's area, for the room under short lists.
   */
  const listPans = useMemo(() => {
    const shouldBegin = (recognizer: PanGestureRecognizer): boolean => {
      const reference = frame.current
      if (reference === null) return false
      const velocity = recognizer.velocity(reference as never)
      if (Math.abs(velocity.y) <= Math.abs(velocity.x)) return false
      if (latest.current.detent !== 'full') return true
      return scrollTop.current <= 0.5 && velocity.y > 0
    }
    return [0, 1].map(() => {
      const recognizer = sheetPan()
      recognizer.gestureRecognizerShouldBegin = shouldBegin
      return recognizer
    })
  }, [])

  const tap = useMemo(() => {
    const recognizer = new TapGestureRecognizer()
    recognizer.onTap = () => latest.current.onDetent(latest.current.detent === 'collapsed' ? 'half' : 'collapsed')
    return recognizer
  }, [])

  // At full height the list scrolls in the sheet, with room under it for the tab bar and banners the sheet runs under
  // (so its square bottom never shows), so every row can scroll up into view. Below full height it is as tall as its
  // rows and cannot scroll, so a drag on it moves the sheet instead (UIKit's scroll view only takes a drag when it has
  // somewhere to scroll); the 2 points spare keep rounding from leaving it a fraction of a point to scroll. The offset
  // starts at the top when the sheet reaches full height, and stays wherever it is scrolled to while it stays there.
  const scrolls = detent === 'full'
  const listLayout = scrolls ? { flex: 1, paddingBottom: 0 } : { flex: 0, paddingBottom: 2 }
  const listPadding = scrolls ? bottom + 24 : 24

  return (
    <View
      ref={sheet}
      layout={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: full + bottom }}
      style={{ background: theme.bg, cornerRadius: radius.sheet, cornerCurve: 'continuous', boxShadow: SHEET_SHADOW }}
    >
      <View gestureRecognizers={[pan]} layout={{ height: SHEET_HEADER, paddingHorizontal: gutter }}>
        <View gestureRecognizers={[tap]} layout={{ height: 22, alignItems: 'center', justifyContent: 'center' }}>
          <View layout={{ width: 38, height: 5 }} style={{ background: theme.lineStrong, cornerRadius: 3 }} />
        </View>
        <Segmented<SheetList>
          options={[
            { value: 'bestbet', label: 'Best bet' },
            { value: 'nearest', label: 'Nearest' },
          ]}
          value={list}
          onChange={(next) => {
            onList(next)
            if (detent === 'collapsed') onDetent('half')
          }}
        />
        <SheetCaption list={list} prefs={prefs} />
      </View>
      <View gestureRecognizers={listPans.slice(1)} layout={{ flex: 1 }}>
        <ScrollView layout={listLayout} contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false} onScroll={onScroll}>
          <ScrollViewContent gestureRecognizers={listPans.slice(0, 1)} layout={{ paddingHorizontal: gutter, paddingTop: 4, paddingBottom: listPadding }}>
            {detent === 'collapsed' ? null : <SheetBody list={list} prefs={prefs} selectedId={selectedId} onPick={onPick} onOpen={onOpen} active={active} now={now} />}
          </ScrollViewContent>
        </ScrollView>
      </View>
    </View>
  )
}

const SHEET_SHADOW = [{ offsetX: 0, offsetY: -2, blurRadius: 16, color: '#0000002E' }]

function SheetCaption({ list, prefs }: { list: SheetList; prefs: Prefs }) {
  const docks = prefs.mode === 'docks'
  const what = docks ? 'free docks' : typeWord(prefs.bikeType, 2)
  const text = list === 'bestbet' ? (docks ? 'Best bet ranks bikes; Nearest lists free docks' : `${capital(what)} within ${prefs.walkLimit} min, likeliest to still be there`) : `Nearest ${what}, by distance`
  return (
    <Txt size={12.5} weight="medium" tone="text2" lines={1} layout={{ marginTop: 8 }}>
      {text}
    </Txt>
  )
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function SheetBody({ list, prefs, selectedId, onPick, onOpen, active, now }: { list: SheetList; prefs: Prefs; selectedId: string | undefined; onPick: (row: Ranked) => void; onOpen: (id: string) => void; active: boolean; now: number }) {
  const stations = useStations()
  const location = useLocation()
  const predictions = useArrivalPredictions(now, active)
  const origin = location.position
  const docks = prefs.mode === 'docks'

  const best = useMemo(() => (origin === undefined || docks || list !== 'bestbet' ? undefined : rankBestBet({ info: stations.info, live: stations.live, origin: origin }, prefs.bikeType, predictions, prefs.walkLimit)), [origin, docks, list, stations.info, stations.live, prefs.bikeType, prefs.walkLimit, predictions])
  const nearest = useMemo(() => (origin === undefined || list !== 'nearest' ? undefined : rankNearest({ info: stations.info, live: stations.live, origin: origin }, docks ? 'docks' : 'bikes', prefs.bikeType, predictions)), [origin, docks, list, stations.info, stations.live, prefs.bikeType, predictions])

  if (origin === undefined) {
    return (
      <Notice text={location.permission === 'denied' ? 'Location is off for Bicing. Turn it on in Settings to rank the stations near you.' : 'Bicing needs your location to rank the stations near you.'}>
        {location.permission === 'denied' ? null : <Button label="Use my location" kind="ghost" icon="locate" onPress={() => void locate()} layout={{ marginTop: 12 }} />}
      </Notice>
    )
  }

  if (list === 'bestbet') {
    if (docks) return <Notice text="During a ride the map shows free docks. Best bet ranks bikes: switch the map to Bikes, or open Nearest for the closest free docks." />
    if (best === undefined || best.length === 0) {
      return <Notice text={`No ${typeWord(prefs.bikeType, 2)} within ${prefs.walkLimit} min on foot right now. Nearest lists the closest ones; the walking limit is in Account.`} />
    }
    const [first, ...rest] = best
    return (
      <View layout={{ gap: 8 }}>
        {first !== undefined ? <BestCard row={first} type={prefs.bikeType} selected={first.id === selectedId} onPress={() => (first.id === selectedId ? onOpen(first.id) : onPick(first))} forecastLoading={predictions === undefined} /> : null}
        {rest.map((row, index) => (
          <StationRow key={row.id} row={row} rank={index + 2} type={prefs.bikeType} docks={false} selected={row.id === selectedId} onPress={() => (row.id === selectedId ? onOpen(row.id) : onPick(row))} />
        ))}
      </View>
    )
  }

  const answer = nearest ?? { rows: [], skipped: 0 }
  const what = docks ? 'free docks' : typeWord(prefs.bikeType, 2)
  return (
    <View layout={{ gap: 2 }}>
      {answer.skipped > 0 ? (
        <Txt size={13} tone="text2" layout={{ paddingVertical: 6 }}>
          {`${answer.skipped} nearer ${answer.skipped === 1 ? 'station has' : 'stations have'} no ${what} right now`}
        </Txt>
      ) : null}
      {answer.rows.length === 0 ? <Notice text={`No ${what} anywhere near right now.`} /> : null}
      {answer.rows.map((row, index) => (
        <StationRow key={row.id} row={row} rank={index + 1} type={prefs.bikeType} docks={docks} selected={row.id === selectedId} onPress={() => (row.id === selectedId ? onOpen(row.id) : onPick(row))} />
      ))}
    </View>
  )
}

function Notice({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <View layout={{ paddingVertical: 14 }}>
      <Txt size={14.5} tone="text2" lineHeight={20}>
        {text}
      </Txt>
      {children}
    </View>
  )
}

/** The arrival verdict as a line: "✓ Very likely still there when you arrive · 7 min · 97 %" (the percent never wraps apart). */
export function verdictLine(row: Pick<Ranked, 'walk' | 'probability' | 'chance'>): string {
  const { mark, text } = verdict(row.chance)
  const percent = row.probability !== undefined ? ` · ${forecastPercent(row.probability)}\u00a0%` : ''
  return `${mark} ${text} · ${row.walk} min${percent}`
}

export function chanceColor(theme: Theme, chance: Ranked['chance']): string {
  return chance === 'high' ? theme.goodText : chance === 'medium' ? theme.warnText : chance === 'low' ? theme.badText : theme.text2
}

function BestCard({ row, type, selected, onPress, forecastLoading }: { row: Ranked; type: BikeType; selected: boolean; onPress: () => void; forecastLoading: boolean }) {
  const theme = useTheme()
  return (
    <Pressable onPress={onPress} feedback={false} layout={{ paddingHorizontal: 16, paddingVertical: 14, gap: 6, borderWidth: selected ? 2 : 0 }} style={{ background: theme.surface, borderColor: theme.text, cornerRadius: radius.card, cornerCurve: 'continuous' }}>
      <Txt size={12.5} weight="semibold" tone="text2" lines={1}>
        {`Best bet · ${row.walk} min walk · ${distance(row.metres)}`}
      </Txt>
      <View layout={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <Txt size={40} serif lines={1}>
          {String(row.count)}
        </Txt>
        <Txt size={15} weight="semibold" tone="text2" lines={1} layout={{ marginBottom: 7, flexShrink: 1 }}>
          {typeWord(type, row.count)}
        </Txt>
        <View layout={{ flex: 1 }} />
        <Split row={row} />
      </View>
      <Txt size={16} weight="semibold" lines={2}>
        {stationName(row.info.name)}
      </Txt>
      <Txt size={14} weight="semibold" color={chanceColor(theme, row.chance)} lines={2}>
        {forecastLoading && row.probability === undefined ? `Loading the forecast · ${row.walk} min` : verdictLine(row)}
      </Txt>
      {selected ? (
        <Txt size={12.5} tone="text2">
          {'On the map. Tap again for the station.'}
        </Txt>
      ) : null}
    </Pressable>
  )
}

/** Mechanical and e-bike counts side by side, the e-bikes with a bolt. */
function Split({ row, small = false }: { row: Ranked; small?: boolean }) {
  const theme = useTheme()
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: small ? 6 : 8, marginBottom: small ? 0 : 6 }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        <Icon name="bike" size={small ? 13 : 15} color={theme.text2} />
        <Txt size={small ? 12 : 14} weight="semibold" tone="text2">
          {String(row.live.mechanical)}
        </Txt>
      </View>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        <Icon name="bolt" size={small ? 12 : 14} color={theme.waterText} />
        <Txt size={small ? 12 : 14} weight="semibold" color={theme.waterText}>
          {String(row.live.electric)}
        </Txt>
      </View>
    </View>
  )
}

function StationRow({ row, rank, type, docks, selected, onPress }: { row: Ranked; rank: number; type: BikeType; docks: boolean; selected: boolean; onPress: () => void }) {
  const theme = useTheme()
  const detail = docks ? `${row.walk} min · ${distance(row.metres)}` : row.chance === 'unknown' ? `${row.walk} min · ${distance(row.metres)}` : `${row.walk} min · ${verdict(row.chance).mark} ${row.chance === 'high' ? 'likely still there' : row.chance === 'medium' ? 'may be gone by then' : 'probably gone by then'}`
  return (
    <Pressable onPress={onPress} feedback={false} layout={{ minHeight: 60, paddingHorizontal: 10, paddingVertical: 8, marginHorizontal: -10, flexDirection: 'row', alignItems: 'center', gap: 12 }} style={{ background: selected ? theme.surface : undefined, cornerRadius: radius.md }}>
      <View layout={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 }} style={{ borderColor: theme.lineStrong, cornerRadius: 13 }}>
        <Txt size={13} weight="bold" tone="text2">
          {String(rank)}
        </Txt>
      </View>
      <View layout={{ flex: 1, gap: 2 }}>
        <Txt size={15.5} weight="semibold" lines={1}>
          {stationName(row.info.name)}
        </Txt>
        <Txt size={13} weight="medium" color={docks ? theme.text2 : chanceColor(theme, row.chance)} lines={1}>
          {detail}
        </Txt>
      </View>
      <View layout={{ alignItems: 'flex-end', minWidth: 44 }}>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View layout={{ width: 8, height: 8 }} style={{ background: countColor(theme, row.count, true), cornerRadius: 4 }} />
          <Txt size={22} weight="semibold" lines={1}>
            {String(row.count)}
          </Txt>
        </View>
        {docks || type !== 'any' ? (
          <Txt size={11.5} tone="text2" lines={1}>
            {docks ? (row.count === 1 ? 'dock' : 'docks') : typeWord(type, row.count)}
          </Txt>
        ) : (
          <Split row={row} small />
        )}
      </View>
    </Pressable>
  )
}

/** For MapTab: the sheet's list and detent at launch, from the owner's default view. */
export function launchState(view: Prefs['launchView']): { list: SheetList; detent: Detent } {
  if (view === 'bestbet') return { list: 'bestbet', detent: 'half' }
  if (view === 'nearest') return { list: 'nearest', detent: 'half' }
  return { list: 'bestbet', detent: 'collapsed' }
}
