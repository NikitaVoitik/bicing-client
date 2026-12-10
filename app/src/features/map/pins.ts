import type { Theme } from '../../theme'

/**
 * The colour of a count's level, for the dots and figures next to a number in lists and the station sheet: none (0)
 * grey, few (1–4) amber, plenty (5+) green; out of service grey. Colour never carries the level alone: the number is
 * always next to it. The map's rings do not use it: their arcs are coloured by kind, as the legend says.
 */
export function countColor(theme: Theme, count: number, inService: boolean): string {
  if (inService === false || count <= 0) return theme.outline
  if (count <= 4) return theme.warn
  return theme.good
}
