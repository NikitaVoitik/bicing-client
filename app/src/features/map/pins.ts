import type { Theme } from '../../theme'

/** The colour of a count: none, a few, plenty. Out of service is grey. The map's pins use the same rule natively. */
export function countColor(theme: Theme, count: number, inService: boolean): string {
  if (inService === false) return theme.outline
  if (count === 0) return theme.bad
  if (count <= 2) return theme.warn
  return theme.good
}
