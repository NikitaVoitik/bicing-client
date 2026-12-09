import { MAAS } from '../config'
import { authedRequest } from './session'
import { toMs } from './pbsc'

/** `bicing-api/bicing/info/{userId}`: the Bicing plan as SMOU knows it. */
export type BicingInfo = {
  planName: string
  status: string
  startTime?: number
  endTime?: number
  autoRenew?: boolean
  virtualKey?: boolean
  vinculationStatus: string
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

export async function fetchBicingInfo(userId: string): Promise<BicingInfo> {
  const body = await authedRequest<Record<string, unknown> | undefined>(`${MAAS}/bicing-api/bicing/info/${encodeURIComponent(userId)}`)
  const item = body ?? {}
  return {
    planName: str(item.planName),
    status: str(item.status),
    startTime: toMs(item.startTime),
    endTime: toMs(item.endTime),
    autoRenew: typeof item.autoRenew === 'boolean' ? item.autoRenew : undefined,
    virtualKey: typeof item.virtualKey === 'boolean' ? item.virtualKey : undefined,
    vinculationStatus: str(item.vinculationStatus),
  }
}
