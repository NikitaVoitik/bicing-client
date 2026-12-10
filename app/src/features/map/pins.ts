import type { Theme } from '../../theme'

/**
 * The colour of a count's level: none (0) grey, few (1–4) amber, plenty (5+) green; out of service grey. The map's
 * rings use the same levels natively (RingLevel in StationAnnotation.swift). Colour never carries the level alone: the
 * number is always next to it, and a none ring is dashed.
 */
export function countColor(theme: Theme, count: number, inService: boolean): string {
  if (inService === false || count <= 0) return theme.outline
  if (count <= 4) return theme.warn
  return theme.good
}
