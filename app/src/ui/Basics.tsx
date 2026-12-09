import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { List, View, createListDataSource, type ListRenderers, type ViewProps } from 'nitro-ui-renderer'
import { useTextScale } from '../lib/textScale'
import { radius, useTheme } from '../theme'
import { Icon, type IconName } from './Icon'
import { Pressable } from './Pressable'
import { Txt } from './Txt'

type Layout = NonNullable<ViewProps['layout']>

/** Smallest tap target, in points. A control may be drawn smaller; its target never is. */
export const TARGET = 44

/** Text scale from which pills and chips get taller and several screens re-flow (SPEC section 3). */
export const LARGE_TEXT = 1.15

/** True at the text sizes where layouts switch to their large-text form. */
export function useLargeText(): boolean {
  return useTextScale() >= LARGE_TEXT
}

export function Row({ children, gap = 0, align = 'center', justify, layout }: { children: ReactNode; gap?: number; align?: Layout['alignItems']; justify?: Layout['justifyContent']; layout?: Layout }) {
  return <View layout={{ flexDirection: 'row', alignItems: align, justifyContent: justify, gap: gap, ...layout }}>{children}</View>
}

/** A 1 pt hairline. */
export function Divider({ inset = 0, color }: { inset?: number; color?: string }) {
  const theme = useTheme()
  return <View layout={{ height: 1, marginLeft: inset }} style={{ background: color ?? theme.line }} />
}

type CardTone = 'surface' | 'raised' | 'sunken' | 'peach' | 'sage' | 'blue' | 'accent'

/**
 * A fill, nothing else: no border, no shadow. `hero` is the one large card of a screen (radius 26).
 * A card never holds another card or a bordered box.
 */
export function Card({ children, layout, padded = true, onPress, tone = 'surface', hero = false, fill }: { children: ReactNode; layout?: Layout; padded?: boolean; onPress?: () => void; tone?: CardTone; hero?: boolean; fill?: string }) {
  const theme = useTheme()
  const background = fill ?? (tone === 'accent' ? theme.sage : theme[tone])
  const cardLayout: Layout = { paddingHorizontal: padded ? (hero ? 18 : 14) : 0, paddingVertical: padded ? (hero ? 16 : 13) : 0, ...layout }
  const style = { background: background, cornerRadius: hero ? radius.hero : radius.card, cornerCurve: 'continuous' as const }
  if (onPress !== undefined) {
    return (
      <Pressable onPress={onPress} feedback={false} layout={cardLayout} style={style}>
        {children}
      </Pressable>
    )
  }
  return (
    <View layout={cardLayout} style={style}>
      {children}
    </View>
  )
}

export type ButtonKind = 'primary' | 'lime' | 'ghost' | 'text' | 'danger' | 'destructive'

export type ButtonProps = {
  label: string
  onPress: () => void
  /**
   * primary: accent fill. lime: the night accent, on any screen. ghost: 1 pt border.
   * text: no fill or border, 44 tall. danger: a destructive text button. destructive: the Erase fill.
   */
  kind?: ButtonKind
  icon?: IconName
  disabled?: boolean
  layout?: Layout
}

/**
 * The 54 pt action button. Disabled keeps its label: it names the action, never an instruction.
 * A label that does not fit on one line ("Start Upper body A", at large text) wraps and the button grows.
 */
export function Button({ label, onPress, kind = 'primary', icon, disabled = false, layout }: ButtonProps) {
  const theme = useTheme()
  const isText = kind === 'text' || kind === 'danger'
  let background: string | undefined
  let color = theme.text
  let border: string | undefined
  if (kind === 'primary') {
    background = theme.accent
    color = theme.onAccent
  } else if (kind === 'lime') {
    background = theme.lime
    color = theme.onLime
  } else if (kind === 'destructive') {
    background = theme.destructive
    color = theme.onDestructive
  } else if (kind === 'ghost') {
    border = theme.lineStrong
  } else if (kind === 'danger') {
    color = theme.badText
  }
  if (disabled) {
    color = theme.disabledText
    if (isText === false) {
      background = theme.disabledBg
      border = theme.disabledLine
    }
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      dimDisabled={false}
      haptic={kind === 'primary' || kind === 'lime' ? 'light' : 'selection'}
      layout={{ minHeight: isText ? TARGET : 54, paddingHorizontal: 16, paddingVertical: isText ? 0 : 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: border !== undefined ? 1 : 0, ...layout }}
      style={{ background: background, borderColor: border, cornerRadius: radius.button, cornerCurve: 'continuous' }}
    >
      {icon !== undefined ? <Icon name={icon} size={20} bold color={color} /> : null}
      <Txt size={isText ? 15 : 16.5} weight="semibold" color={color} align="center" layout={{ flexShrink: 1 }}>
        {label}
      </Txt>
    </Pressable>
  )
}

export type PillKind = 'filled' | 'soft' | 'outline' | 'lime'

/**
 * 36 tall (40 `tall`, and at large text), in a 44 pt target that does not change the layout around it.
 * Soft has no border, ever: its fill is one step from what it sits on, so say where it sits with `on`
 * (`bg`: surface fill; `surface`: raised fill; `tint`: bg fill). Outline only on bg and surface.
 */
export function Pill({ label, onPress, kind = 'filled', on = 'bg', icon, iconColor, trailingIcon, tall = false, disabled = false, color, fill, padding = 15, layout }: { label: string; onPress?: () => void; kind?: PillKind; on?: 'bg' | 'surface' | 'tint'; icon?: IconName; iconColor?: string; trailingIcon?: IconName; tall?: boolean; disabled?: boolean; color?: string; fill?: string; padding?: number; layout?: Layout }) {
  const theme = useTheme()
  const large = useLargeText()
  const height = tall || large ? 40 : 36
  let background: string | undefined
  let text = theme.text
  let border: string | undefined
  if (kind === 'filled') {
    background = theme.accent
    text = theme.onAccent
  } else if (kind === 'lime') {
    background = theme.lime
    text = theme.onLime
  } else if (kind === 'soft') {
    background = on === 'bg' ? theme.surface : on === 'surface' ? theme.raised : theme.bg
  } else {
    border = theme.lineStrong
  }
  if (disabled) {
    background = kind === 'outline' ? undefined : theme.disabledBg
    text = theme.disabledText
  }
  const resolved = color ?? text
  const body = (
    <View layout={{ height: height, paddingHorizontal: padding, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: border !== undefined ? 1 : 0 }} style={{ background: fill ?? background, borderColor: border, cornerRadius: height / 2 }}>
      {icon !== undefined ? <Icon name={icon} size={16} color={iconColor ?? resolved} /> : null}
      <Txt size={14} weight="semibold" color={resolved} lines={1}>
        {label}
      </Txt>
      {trailingIcon !== undefined ? <Icon name={trailingIcon} size={15} color={resolved} /> : null}
    </View>
  )
  const outer: Layout = { height: TARGET, marginVertical: (height - TARGET) / 2, justifyContent: 'center', flexShrink: 0, ...layout }
  if (onPress === undefined) return <View layout={outer}>{body}</View>
  return (
    <Pressable onPress={onPress} disabled={disabled} dimDisabled={false} haptic={kind === 'filled' || kind === 'lime' ? 'light' : 'selection'} layout={outer}>
      {body}
    </Pressable>
  )
}

/** A text link: 14 / 600 in `text`, in a 44 pt target. */
export function Link({ label, onPress, tone = 'text', icon, lead, size = 14, color, edge, layout }: { label: string; onPress: () => void; tone?: 'text' | 'text2' | 'bad'; icon?: IconName; /** An icon before the label, as on an action row (+ Add set). */ lead?: IconName; size?: number; color?: string; /** A short label is centred in its 44 pt target; at the edge of a row it sits flush with that edge instead. */ edge?: 'start' | 'end'; layout?: Layout }) {
  const theme = useTheme()
  const resolved = color ?? (tone === 'bad' ? theme.badText : theme[tone])
  return (
    <Pressable onPress={onPress} feedback={false} layout={{ minHeight: TARGET, marginVertical: -12, minWidth: TARGET, flexDirection: 'row', alignItems: 'center', justifyContent: edge === 'end' ? 'flex-end' : edge === 'start' ? 'flex-start' : 'center', gap: lead !== undefined ? 6 : 2, flexShrink: 0, ...layout }}>
      {lead !== undefined ? <Icon name={lead} size={16} bold color={resolved} /> : null}
      <Txt size={size} weight="semibold" color={resolved} lines={1}>
        {label}
      </Txt>
      {icon !== undefined ? <Icon name={icon} size={15} color={resolved} /> : null}
    </Pressable>
  )
}

/**
 * Round icon button: 40 with a 20 icon, or 36 with an 18 (bold) icon. 1 pt `line` border on a `bg` fill;
 * in night a `lineStrong` border and no fill. `bare` draws the icon alone (a close ×, a swap) in the same target.
 */
export function RoundButton({ name, onPress, small = false, bare = false, color, border, fill, size, layout }: { name: IconName; onPress: () => void; small?: boolean; bare?: boolean; color?: string; border?: string; fill?: string; size?: number; layout?: Layout }) {
  const theme = useTheme()
  const circle = size ?? (small ? 36 : 40)
  const icon = bare ? (small ? 18 : 20) : circle >= 52 ? 22 : small ? 18 : 20
  const slop = Math.max(0, (TARGET - circle) / 2)
  return (
    <Pressable onPress={onPress} layout={{ width: circle + slop * 2, height: circle + slop * 2, margin: -slop, alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...layout }}>
      <View
        layout={{ width: circle, height: circle, alignItems: 'center', justifyContent: 'center', borderWidth: bare ? 0 : 1 }}
        style={{ background: bare ? undefined : (fill ?? (theme.night === true ? undefined : theme.bg)), borderColor: bare ? undefined : (border ?? (theme.night === true ? theme.lineStrong : theme.line)), cornerRadius: circle / 2 }}
      >
        <Icon name={name} size={icon} bold={small || bare ? true : undefined} color={color ?? (bare ? theme.text2 : theme.text)} />
      </View>
    </Pressable>
  )
}

/** The round + in a list row: 36, 1 pt `lineStrong`. After a tap it fills with the accent and shows a tick for 1.4 s. */
export function PlusButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme()
  const [done, setDone] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(
    () => () => {
      if (timer.current !== undefined) clearTimeout(timer.current)
    },
    [],
  )
  return (
    <Pressable
      onPress={() => {
        onPress()
        setDone(true)
        if (timer.current !== undefined) clearTimeout(timer.current)
        timer.current = setTimeout(() => setDone(false), 1400)
      }}
      haptic="light"
      layout={{ width: TARGET, height: TARGET, margin: -4, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
    >
      <View layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1 }} style={{ background: done ? theme.accent : undefined, borderColor: done ? theme.accent : theme.lineStrong, cornerRadius: 18 }}>
        <Icon name={done ? 'check' : 'plus'} size={18} color={done ? theme.onAccent : theme.text} />
      </View>
    </Pressable>
  )
}

/**
 * 34 tall (38 at large text), `surface`, 13.5 / 600. Selected: accent. `sage` marks muscles.
 * Chips sit in one scroll row (`HScroll`) or wrap; they never shrink.
 */
export function Chip({ label, selected = false, onPress, sage = false, on = 'bg' }: { label: string; selected?: boolean; onPress?: () => void; sage?: boolean; on?: 'bg' | 'surface'; icon?: IconName }) {
  const theme = useTheme()
  const large = useLargeText()
  const height = large ? 38 : 34
  const body = (
    <View layout={{ height: height, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center' }} style={{ background: selected ? theme.accent : sage ? theme.sage2 : on === 'surface' ? theme.raised : theme.surface, cornerRadius: height / 2 }}>
      <Txt size={13.5} weight="semibold" color={selected ? theme.onAccent : theme.text} lines={1}>
        {label}
      </Txt>
    </View>
  )
  const outer: Layout = { height: TARGET, marginVertical: (height - TARGET) / 2, justifyContent: 'center', flexShrink: 0 }
  if (onPress === undefined) return <View layout={outer}>{body}</View>
  return (
    <Pressable onPress={onPress} layout={outer}>
      {body}
    </Pressable>
  )
}

// A constant: the style diff compares shadow lists by identity.
const SEGMENT_SHADOW = [{ offsetX: 0, offsetY: 1, blurRadius: 3, color: '#00000024' }]

export type Option<T> = { value: T; label: string }

/**
 * Track `control`, radius 22, 4 padding, 4 between segments; segment 36 tall, 14.5 / 600.
 * Two, three or four equal segments. Four whose labels no longer fit at large text become a list with a tick
 * (pass `listWhenLarge`).
 */
export function Segmented<T extends string | number>({ options, value, onChange, layout, listWhenLarge = false }: { options: readonly Option<T>[]; value: T; onChange: (value: T) => void; layout?: Layout; listWhenLarge?: boolean }) {
  const theme = useTheme()
  const large = useLargeText()
  if (listWhenLarge && large) {
    return (
      <Group layout={layout}>
        {options.map((option, index) => (
          <GroupRow key={`${option.value}`} title={option.label} onPress={() => onChange(option.value)} tick={option.value === value} last={index === options.length - 1} chevron={false} />
        ))}
      </Group>
    )
  }
  return (
    <View layout={{ flexDirection: 'row', padding: 4, gap: 4, ...layout }} style={{ background: theme.control, cornerRadius: radius.card, cornerCurve: 'continuous' }}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable key={`${option.value}`} onPress={() => onChange(option.value)} feedback={false} layout={{ flex: 1, height: TARGET, marginVertical: -4, justifyContent: 'center' }}>
            <View
              layout={{ height: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}
              style={{ background: selected ? theme.controlActive : undefined, cornerRadius: 18, boxShadow: selected && theme.dark === false ? SEGMENT_SHADOW : undefined }}
            >
              <Txt size={14.5} weight="semibold" color={selected ? theme.text : theme.text2} lines={1}>
                {option.label}
              </Txt>
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}

/**
 * Progress track: 5 tall (water 6), radius half its height, `accentSoft` under an `accent` fill.
 * Over target (`over` > 0, a share of the width): the last part is `bad`, with a 2 pt gap before it, at least 8 % wide.
 */
export function Track({ value, max, height = 5, color, track, overColor, gapColor, showOver = false }: { value: number; max: number; height?: number; color?: string; track?: string; overColor?: string; /** The colour of what the track sits on, drawn as the 2 pt gap before the over part. */ gapColor?: string; showOver?: boolean }) {
  const theme = useTheme()
  const ratio = max > 0 ? Math.max(0, value / max) : 0
  const over = showOver && ratio > 1
  if (over) {
    const share = Math.max(0.08, 1 - 1 / ratio)
    return (
      <View layout={{ height: height, flexDirection: 'row', overflow: 'hidden' }} style={{ cornerRadius: height / 2 }}>
        <View layout={{ flex: 1 - share, height: height }} style={{ background: color ?? theme.accent }} />
        <View layout={{ width: 2, height: height }} style={{ background: gapColor ?? theme.bg }} />
        <View layout={{ flex: share, height: height }} style={{ background: overColor ?? theme.bad }} />
      </View>
    )
  }
  const width = `${Math.min(1, ratio) * 100}%` as const
  return (
    <View layout={{ height: height, overflow: 'hidden' }} style={{ background: track ?? theme.accentSoft, cornerRadius: height / 2 }}>
      <View layout={{ height: height, width: width }} style={{ background: color ?? theme.accent, cornerRadius: height / 2 }} />
    </View>
  )
}

/** Section title: Fraunces 21, with an optional text link or caption on the right. 20 above, 6 below. */
export function SectionTitle({ title, action, onAction, detail, size = 21, top = 20, bottom = 6 }: { title: string; action?: string; onAction?: () => void; detail?: string; size?: number; top?: number; bottom?: number }) {
  const large = useLargeText()
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: large ? 'wrap' : 'nowrap', rowGap: 2, columnGap: 12, marginTop: top, marginBottom: bottom }}>
      <Txt size={size} serif lineHeight={Math.round(size * 1.15)} layout={{ flexShrink: 1 }}>
        {title}
      </Txt>
      {detail !== undefined ? (
        <Txt size={13.5} tone="text2">
          {detail}
        </Txt>
      ) : null}
      {action !== undefined && onAction !== undefined ? <Link label={action} onPress={onAction} /> : null}
    </View>
  )
}

/** Group head: 13.5 / 600 in `text2`, 18 above and 2 below. */
export function GroupHead({ title, top = 18, bottom = 2 }: { title: string; top?: number; bottom?: number }) {
  return (
    <Txt size={13.5} weight="semibold" tone="text2" layout={{ marginTop: top, marginBottom: bottom }}>
      {title}
    </Txt>
  )
}

/** Field label: 13.5 / 600 `text2`, 6 below. */
export function FieldLabel({ children, top = 18 }: { children: string; top?: number }) {
  return (
    <Txt size={13.5} weight="semibold" tone="text2" layout={{ marginTop: top, marginBottom: 6 }}>
      {children}
    </Txt>
  )
}

/**
 * A list row: min 56, 10 vertical padding, a hairline under it at full content width. Optional tile, a 16 / 600 title
 * and one 13 line under it, then a trailing value, chevron, pill or round +. Text-only rows leave the tile out.
 */
export function ListRow({ title, subtitle, subtitleLines, subtitleColor, titleLines = 2, tile, value, chevron, right, onPress, onLongPress, danger = false, detail, icon, last = false, minHeight = 56, paddingVertical = 10, titleSize = 16 }: {
  title: string
  subtitle?: string
  /** Leave out to let the line under the title wrap as far as it needs. */
  subtitleLines?: number
  subtitleColor?: string
  /** Names wrap to two lines before they truncate (three at large text). */
  titleLines?: number
  tile?: ReactNode
  /** Trailing value, 15 / 600. */
  value?: string
  /** Trailing value in `text2`, 15 / 400 (the old `detail`). */
  detail?: string
  chevron?: boolean
  right?: ReactNode
  onPress?: () => void
  onLongPress?: () => void
  danger?: boolean
  icon?: IconName
  /** No hairline under the row. */
  last?: boolean
  minHeight?: number
  paddingVertical?: number
  titleSize?: number
}) {
  const theme = useTheme()
  const large = useLargeText()
  const showChevron = chevron === true || (chevron === undefined && onPress !== undefined && right === undefined && value === undefined)
  const content = (
    <View layout={{ minHeight: minHeight, paddingVertical: paddingVertical, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {tile}
      {icon !== undefined ? <Icon name={icon} size={20} color={danger ? theme.badText : theme.text} /> : null}
      <View layout={{ flex: 1, gap: 2 }}>
        <Txt size={titleSize} weight="semibold" color={danger ? theme.badText : theme.text} lines={large ? Math.max(3, titleLines) : titleLines} lineHeight={Math.round(titleSize * 1.25)}>
          {title}
        </Txt>
        {subtitle !== undefined && subtitle !== '' ? (
          <Txt size={13} color={subtitleColor ?? theme.text2} lines={subtitleLines === undefined ? undefined : large ? Math.max(2, subtitleLines) : subtitleLines} lineHeight={17}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {value !== undefined ? (
        <Txt size={15} weight="semibold" lines={1}>
          {value}
        </Txt>
      ) : null}
      {detail !== undefined ? (
        <Txt size={15} tone="text2" lines={1}>
          {detail}
        </Txt>
      ) : null}
      {right}
      {showChevron ? <Icon name="chevron-right" size={16} color={theme.text2} /> : null}
    </View>
  )
  return (
    <View>
      {onPress !== undefined || onLongPress !== undefined ? (
        <Pressable onPress={onPress} onLongPress={onLongPress} feedback={false}>
          {content}
        </Pressable>
      ) : (
        content
      )}
      {last ? null : <Divider />}
    </View>
  )
}

/** "+ New food", "+ New routine", "Add to Lunch": the first or last row of the list it adds to. Min 52. */
export function ActionRow({ label, onPress, icon = 'plus', minHeight = 52, last = false, right }: { label: string; onPress: () => void; icon?: IconName; minHeight?: number; last?: boolean; right?: ReactNode }) {
  const theme = useTheme()
  return (
    <View>
      <View layout={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={onPress} feedback={false} layout={{ flex: 1, minHeight: minHeight, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name={icon} size={18} color={theme.text} />
          <Txt size={15.5} weight="semibold" layout={{ flexShrink: 1 }}>
            {label}
          </Txt>
        </Pressable>
        {right}
      </View>
      {last ? null : <Divider />}
    </View>
  )
}

/** A grouped list: `surface`, radius 22, 16 horizontal padding. Rows are `GroupRow`s. */
export function Group({ children, layout, fill }: { children: ReactNode; layout?: Layout; fill?: string }) {
  const theme = useTheme()
  return (
    <View layout={{ paddingHorizontal: 16, paddingVertical: 2, ...layout }} style={{ background: fill ?? theme.surface, cornerRadius: radius.card, cornerCurve: 'continuous' }}>
      {children}
    </View>
  )
}

/**
 * A row of a grouped list: min 52, 15.5 / 600, a hairline between rows (pass `last` on the last one).
 * Right side: a value in `text2`, then a 16 chevron when the row opens something. A second line grows the row.
 */
export function GroupRow({ title, subtitle, subtitleColor, value, onPress, chevron, right, danger = false, tick, last = false, muted = false, subtitleLines }: { title: string; subtitle?: string; subtitleColor?: string; value?: string; onPress?: () => void; chevron?: boolean; right?: ReactNode; danger?: boolean; /** A tick on the selected row of a choice list. */ tick?: boolean; last?: boolean; /** Does nothing: drawn in `text2`. */ muted?: boolean; /** Leave out to let the subtitle wrap as far as it needs. */ subtitleLines?: number }) {
  const theme = useTheme()
  const showChevron = chevron ?? (onPress !== undefined && right === undefined && tick === undefined)
  const color = danger ? theme.badText : muted ? theme.text2 : theme.text
  const content = (
    <View layout={{ minHeight: 52, paddingVertical: subtitle !== undefined ? 8 : 4, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View layout={{ flex: 1, gap: 1 }}>
        <Txt size={15.5} weight="semibold" color={color} lines={3}>
          {title}
        </Txt>
        {subtitle !== undefined && subtitle !== '' ? (
          <Txt size={13} color={subtitleColor ?? theme.text2} lines={subtitleLines} lineHeight={17}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {value !== undefined ? (
        <Txt size={15} tone="text2" layout={{ flexShrink: 1, maxWidth: '60%' }} align="end">
          {value}
        </Txt>
      ) : null}
      {right}
      {tick === true ? <Icon name="check" size={18} color={theme.text} /> : null}
      {showChevron ? <Icon name="chevron-right" size={16} color={theme.text2} layout={{ marginLeft: value !== undefined ? -4 : 0 }} /> : null}
    </View>
  )
  return (
    <View>
      {onPress !== undefined && muted === false ? (
        <Pressable onPress={onPress} feedback={false}>
          {content}
        </Pressable>
      ) : (
        content
      )}
      {last ? null : <Divider />}
    </View>
  )
}

/** 51 × 31. Off: `lineStrong` with a 1 pt `outline` border and a white knob. On: `toggleOn` with a `toggleKnobOn` knob. */
export function Toggle({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  const theme = useTheme()
  return (
    <Pressable onPress={() => onChange(!value)} feedback={false} layout={{ width: 51, height: TARGET, marginVertical: -6.5, justifyContent: 'center', flexShrink: 0 }}>
      <View layout={{ width: 51, height: 31, justifyContent: 'center', borderWidth: value ? 0 : 1 }} style={{ background: value ? theme.toggleOn : theme.lineStrong, borderColor: value ? undefined : theme.outline, cornerRadius: 15.5 }}>
        <View layout={{ position: 'absolute', left: value ? 23 : 2, top: value ? 3 : 2, width: 25, height: 25 }} style={{ background: value ? theme.toggleKnobOn : '#FFFFFF', cornerRadius: 12.5 }} />
      </View>
    </Pressable>
  )
}

/** 24 square, radius 8, a 1.6 pt `outline` ring. Checked: accent fill with a tick. In a list the whole row toggles. */
export function Checkbox({ checked }: { checked: boolean }) {
  const theme = useTheme()
  return (
    <View layout={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderWidth: checked ? 0 : 1.6, flexShrink: 0 }} style={{ background: checked ? theme.accent : undefined, borderColor: checked ? undefined : theme.outline, cornerRadius: radius.sm, cornerCurve: 'continuous' }}>
      {checked ? <Icon name="check" size={15} color={theme.onAccent} /> : null}
    </View>
  )
}

export type DayTile = { key: string; weekday: string; date: string; /** Cannot be chosen (a future day). */ off?: boolean }

/**
 * Seven equal tiles, 6 apart: 56 tall, radius 16, the weekday over the date. Selected: accent.
 * Today, when it is not the selected day: a 1.5 pt `outline` ring.
 */
export function DayStrip({ days, selected, today, onSelect, layout }: { days: readonly DayTile[]; selected: string; today: string; onSelect: (key: string) => void; layout?: Layout }) {
  const theme = useTheme()
  return (
    <View layout={{ flexDirection: 'row', gap: 6, ...layout }}>
      {days.map((day) => {
        const on = day.key === selected
        const ring = day.key === today && on === false
        const dim = day.off === true
        return (
          <Pressable key={day.key} onPress={() => onSelect(day.key)} disabled={dim} dimDisabled={false} feedback={false} layout={{ flex: 1 }}>
            <View layout={{ height: 56, alignItems: 'center', justifyContent: 'center', gap: 1, borderWidth: ring ? 1.5 : 0 }} style={{ background: on ? theme.accent : undefined, borderColor: ring ? theme.outline : undefined, cornerRadius: radius.lg, cornerCurve: 'continuous' }}>
              <Txt size={11.5} weight="semibold" color={on ? theme.onAccent : dim ? theme.text3 : theme.text2} lines={1} capped>
                {day.weekday}
              </Txt>
              <Txt size={17} weight="semibold" color={on ? theme.onAccent : dim ? theme.text3 : theme.text} lines={1} capped>
                {day.date}
              </Txt>
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}

/**
 * The stepper of estimate and saved-meal lines: 36 tall, `surface`, radius 12, three cells that are each their own
 * 44-tall target: − (44 wide), the value (min 52 wide, tap to type), + (44 wide). So it is at least 140 wide.
 * Flagged: `peach2` with a `flagLine` ring. Invalid: a `bad` ring and the value in `text2`.
 */
export function Stepper({ label, onMinus, onPlus, onValue, state, fill, arrows = false, plusDisabled = false }: { label: string; onMinus: () => void; onPlus: () => void; onValue?: () => void; state?: 'flagged' | 'invalid'; fill?: string; /** ‹ › instead of − + (a date). */ arrows?: boolean; plusDisabled?: boolean }) {
  const theme = useTheme()
  const ring = state === 'flagged' ? theme.flagLine : state === 'invalid' ? theme.bad : undefined
  const cell: Layout = { width: 44, height: TARGET, alignItems: 'center', justifyContent: 'center' }
  return (
    <View layout={{ height: 36, flexDirection: 'row', alignItems: 'center', flexShrink: 0, borderWidth: ring !== undefined ? 1.5 : 0 }} style={{ background: fill ?? (state === 'flagged' ? theme.peach2 : theme.surface), borderColor: ring, cornerRadius: radius.xs, cornerCurve: 'continuous' }}>
      <Pressable onPress={onMinus} layout={{ ...cell, marginLeft: ring !== undefined ? -1.5 : 0 }}>
        <Icon name={arrows ? 'chevron-left' : 'minus'} size={15} color={theme.text2} />
      </Pressable>
      <Pressable onPress={onValue} disabled={onValue === undefined} dimDisabled={false} feedback={false} layout={{ minWidth: 52, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
        <Txt size={14} weight={state === 'invalid' ? 'medium' : 'semibold'} color={state === 'invalid' ? theme.text2 : theme.text} lines={1}>
          {label}
        </Txt>
      </Pressable>
      <Pressable onPress={onPlus} disabled={plusDisabled} layout={{ ...cell, marginRight: ring !== undefined ? -1.5 : 0 }}>
        <Icon name={arrows ? 'chevron-right' : 'plus'} size={15} color={theme.text2} />
      </Pressable>
    </View>
  )
}

/**
 * A serif number with its italic unit on one baseline ("742 kcal").
 *
 * A one-line text is as tall as its font's own line whatever line height is asked for (Fraunces: 1.23 em, with the
 * baseline a quarter em above the bottom), and baseline alignment puts mixed sizes wrong. So the number's line is
 * trimmed to about its digits with margins, and the unit is moved onto the number's baseline by hand.
 */
export function BigNumber({ value, unit, size = 54, unitSize = 24, color, unitColor, gap = 7, layout }: { value: string; unit?: string; size?: number; unitSize?: number; color?: string; unitColor?: string; gap?: number; layout?: Layout }) {
  const theme = useTheme()
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'flex-end', alignSelf: 'flex-start', gap: gap, ...layout }}>
      <Txt size={size} serif color={color ?? theme.text} lines={1} layout={{ marginVertical: -Math.round(size * 0.14) }}>
        {value}
      </Txt>
      {unit !== undefined ? (
        <Txt size={unitSize} serif italic color={unitColor ?? theme.text2} lines={1} layout={{ marginBottom: Math.round(size * 0.113 - unitSize * 0.27) }}>
          {unit}
        </Txt>
      ) : null}
    </View>
  )
}

/**
 * Empty state: one sentence, 15 / 21 `text2`, left-aligned at the top of the empty area, and at most one ghost
 * button or pill 12 under it. No drawing, no icon.
 */
export function Empty({ title, body, action, layout }: { title: string; body?: string; action?: ReactNode; layout?: Layout }) {
  return (
    <View layout={{ paddingTop: 14, alignItems: 'flex-start', gap: 12, ...layout }}>
      <Txt size={15} tone="text2" lineHeight={21}>
        {body !== undefined ? `${title} ${body}` : title}
      </Txt>
      {action}
    </View>
  )
}

/** A status row at the end of a network list: a 16 spinner and 13.5 `text2`. */
export function StatusRow({ text, spinning = false, tone }: { text: string; spinning?: boolean; tone?: 'bad' | 'warn' }) {
  const theme = useTheme()
  return (
    <View layout={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {spinning ? <Spinner size={16} /> : null}
      <Txt size={13.5} color={tone === 'bad' ? theme.badText : tone === 'warn' ? theme.warnText : theme.text2} layout={{ flex: 1 }}>
        {text}
      </Txt>
    </View>
  )
}

/** The `spinner` icon turning once every 0.9 s. */
export function Spinner({ size = 16, color }: { size?: number; color?: string }) {
  const theme = useTheme()
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setTurn((value) => (value + 1) % 12), 75)
    return () => clearInterval(timer)
  }, [])
  return (
    <View layout={{ width: size, height: size }} style={{ rotate: turn * 30 }}>
      <Icon name="spinner" size={size} color={color ?? theme.text2} />
    </View>
  )
}

/** The grey bar that stands where text will be while an AI result is on its way. No shimmer. */
export function Bone({ width, height = 12, color }: { width: number | `${number}%`; height?: number; color?: string }) {
  const theme = useTheme()
  return <View layout={{ width: width, height: height }} style={{ background: color ?? theme.raised, cornerRadius: height / 2 }} />
}

type HScrollRows = { cell: { node: ReactNode; gap: number } }
const hScrollRenderers: ListRenderers<HScrollRows> = {
  cell: ({ item }) => <View layout={{ height: '100%', flexDirection: 'row', alignItems: 'center', paddingRight: item.data.gap }}>{item.data.node}</View>,
}

/**
 * One row of pills that scrolls sideways. A `ScrollView` laid out as a row does not do this: its content is
 * never laid out wider than the viewport unless it has an explicit width, so it clips instead of scrolling
 * (seen on device). A horizontal `List` measures each cell's width. Children need stable keys.
 */
export function HScroll({ children, height, gap = 7, inset = 0, layout, anchorKey }: { children: ReactNode; height: number; gap?: number; inset?: number; layout?: ViewProps['layout']; /** The child with this key is scrolled into view, centred when it can be. */ anchorKey?: string }) {
  const [source] = useState(() => createListDataSource<HScrollRows>())
  const nodes = Children.toArray(children)
  useLayoutEffect(() => {
    // Every render: the cells carry closures (onPress, selected) that change with the parent.
    source.replaceData(
      nodes.map((node, index) => ({ type: 'cell' as const, key: isValidElement(node) && node.key !== null ? String(node.key) : `${index}`, data: { node: node, gap: index < nodes.length - 1 ? gap : 0 } })),
      false,
    )
  })
  return (
    <List
      horizontal
      dataSource={source}
      renderers={hScrollRenderers}
      estimatedItemSize={72.5}
      anchorItem={anchorKey !== undefined ? { type: 'cell', key: anchorKey, alignment: 0.5 } : undefined}
      layout={{ flex: 0, height: height, ...layout }}
      contentPadding={{ left: inset, right: inset }}
      showsHorizontalScrollIndicator={false}
    />
  )
}
