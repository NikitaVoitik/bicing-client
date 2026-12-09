import { useSyncExternalStore } from 'react'
import { Device } from 'app-bicingkit'
import { APP_CLIENT_ID, APP_CLIENT_SECRET, MAAS } from '../config'
import { base64ToBytes, toBase64, utf8Text } from '../lib/base64'
import { HttpError, formBody, requestJson, type RequestOptions } from '../lib/http'
import { uuid } from '../lib/ids'
import { kv } from '../lib/storage'

/**
 * The SMOU account session: the app's two-step login (docs/API.md, section 4), tokens in the Keychain, and
 * `authedRequest`, which every account call goes through. On a 401 it refreshes once and retries; when the refresh is
 * refused the session ends and the app shows the login again. New account features (unlock, reservation) call
 * `authedRequest` (or `pbscRequest` in api/pbsc.ts) and need nothing else from here.
 */

export type Session = {
  accessToken: string
  refreshToken: string
  /** From the access token's claims; the `/users/{id}` and `bicing/info/{id}` paths need it. */
  userId: string
  email: string
  /** ms since the epoch. */
  expiresAt: number
}

type TokenAnswer = { access_token?: string; refresh_token?: string; expires_in?: number }

const VAULT_KEY = 'smou.session'

function readVault(): Session | undefined {
  try {
    const raw = Device.secureGet(VAULT_KEY)
    if (raw === '') return undefined
    const parsed = JSON.parse(raw) as Partial<Session>
    if (typeof parsed.accessToken !== 'string' || typeof parsed.refreshToken !== 'string') return undefined
    return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken, userId: parsed.userId ?? '', email: parsed.email ?? '', expiresAt: parsed.expiresAt ?? 0 }
  } catch {
    return undefined
  }
}

let session: Session | undefined = readVault()
/** Set when a session ended because the server refused it (not by logging out). */
let expired = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

function store(next: Session | undefined): void {
  session = next
  if (next === undefined) Device.secureRemove(VAULT_KEY)
  else Device.secureSet(VAULT_KEY, JSON.stringify(next))
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getSession(): Session | undefined {
  return session
}

export function useSession(): Session | undefined {
  return useSyncExternalStore(subscribe, getSession)
}

/** True once after the server ended the session; `clearExpired` resets it. */
export function useSessionExpired(): boolean {
  return useSyncExternalStore(subscribe, () => expired)
}

export function clearExpired(): void {
  if (expired === false) return
  expired = false
  emit()
}

// ---- device identity the SMOU app sends ----

/** `i-iPhone14,5`: the SMOU app's device string. */
let device: string | undefined

export function deviceString(): string {
  if (device !== undefined) return device
  let model = ''
  try {
    model = Device.modelIdentifier()
  } catch {
    model = ''
  }
  device = `i-${model || 'iPhone'}`
  return device
}

/** A per-install UUID, kept across launches (it identifies the install to SMOU, it is not a secret). */
export function appMobileId(): string {
  const existing = kv.getString('smou.appMobileId')
  if (existing !== undefined && existing.length > 0) return existing
  const id = uuid()
  kv.set('smou.appMobileId', id)
  return id
}

let basic: string | undefined

function basicAuth(): string {
  basic ??= `Basic ${toBase64(`${APP_CLIENT_ID}:${APP_CLIENT_SECRET}`)}`
  return basic
}

function clientHeaders(): Record<string, string> {
  return { Authorization: basicAuth(), 'x-deviceId': deviceString(), 'Content-Type': 'application/x-www-form-urlencoded' }
}

// ---- login ----

export type VerificationAnswer = { codeSent: boolean; needsChangePass: boolean }

/** Step 1: checks the email and password and has SMOU send a verification code. */
export async function requestVerification(email: string, password: string): Promise<VerificationAnswer> {
  const body = await requestJson<Record<string, unknown> | undefined>(`${MAAS}/v5/oauth/verification`, {
    method: 'POST',
    headers: clientHeaders(),
    body: formBody({ client_id: APP_CLIENT_ID, username: email, password: password, device: deviceString(), appMobileId: appMobileId() }),
  })
  const process = body?.verificationCodeProcess
  // The capture showed a non-null process when a code was sent. Anything falsy means the token call needs no code.
  return { codeSent: process !== null && process !== undefined && process !== false, needsChangePass: body?.needsChangePass === true }
}

/** Step 2: exchanges the credentials and the code for tokens, and keeps them in the Keychain. */
export async function completeLogin(email: string, password: string, code: string | undefined): Promise<Session> {
  const fields: Record<string, string> = { grant_type: 'password', client_id: APP_CLIENT_ID, username: email, password: password, appMobileId: appMobileId() }
  if (code !== undefined && code.length > 0) fields.verificationPass = code
  const answer = await requestJson<TokenAnswer>(`${MAAS}/v5/oauth/token`, { method: 'POST', headers: clientHeaders(), body: formBody(fields) })
  const next = sessionFrom(answer, email, undefined)
  expired = false
  store(next)
  return next
}

function sessionFrom(answer: TokenAnswer, email: string, previous: Session | undefined): Session {
  if (typeof answer.access_token !== 'string') throw new Error('The login answer had no token')
  const claims = jwtClaims(answer.access_token)
  const userId = claimString(claims, ['userId', 'user_id', 'uid', 'sub']) ?? previous?.userId ?? ''
  const expiresIn = typeof answer.expires_in === 'number' ? answer.expires_in : 86399
  return {
    accessToken: answer.access_token,
    refreshToken: answer.refresh_token ?? previous?.refreshToken ?? '',
    userId: userId,
    email: email,
    expiresAt: Date.now() + expiresIn * 1000,
  }
}

// ---- refresh and authenticated calls ----

let refreshing: Promise<Session | undefined> | undefined

/** Swaps the refresh token for new tokens. `undefined` (and the session ends) when the server refuses it. */
function refresh(): Promise<Session | undefined> {
  if (refreshing !== undefined) return refreshing
  const current = session
  if (current === undefined || current.refreshToken === '') return Promise.resolve(undefined)
  refreshing = requestJson<TokenAnswer>(`${MAAS}/v5/oauth/token`, {
    method: 'POST',
    headers: clientHeaders(),
    body: formBody({ grant_type: 'refresh_token', client_id: APP_CLIENT_ID, refresh_token: current.refreshToken }),
  })
    .then((answer) => {
      // A logout while refreshing wins.
      if (session === undefined) return undefined
      const next = sessionFrom(answer, current.email, current)
      store(next)
      return next
    })
    .catch((error: unknown) => {
      // Only a refusal ends the session; no connection leaves it for the next try.
      if (error instanceof HttpError && error.status >= 400 && error.status < 500 && session !== undefined) {
        expired = true
        store(undefined)
        return undefined
      }
      throw error
    })
    .finally(() => {
      refreshing = undefined
    })
  return refreshing
}

/** Thrown when there is no session (never logged in, logged out, or refused). */
export class SignedOutError extends Error {
  constructor() {
    super('Not logged in')
  }
}

/**
 * A call with the SMOU bearer token. A token near its expiry is refreshed first; a 401 refreshes once and retries.
 * `extraHeaders` carry what a service adds (PBSC's `x-api-key`).
 */
export async function authedRequest<T>(url: string, options: RequestOptions = {}): Promise<T> {
  let current = session
  if (current === undefined) throw new SignedOutError()
  if (current.expiresAt - Date.now() < 60 * 1000) current = (await refresh()) ?? undefined
  if (current === undefined) throw new SignedOutError()
  const send = (token: string) => requestJson<T>(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${token}`, 'x-deviceId': deviceString() } })
  try {
    return await send(current.accessToken)
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      const next = await refresh()
      if (next === undefined) throw new SignedOutError()
      return send(next.accessToken)
    }
    throw error
  }
}

/** Ends the session on the server (best effort) and forgets the tokens. */
export async function logout(): Promise<void> {
  const current = session
  store(undefined)
  expired = false
  if (current === undefined) return
  try {
    await requestJson<unknown>(`${MAAS}/v5/oauth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${current.accessToken}`, 'x-deviceId': deviceString(), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody({ client_id: APP_CLIENT_ID, refresh_token: current.refreshToken }),
      timeoutMs: 8000,
    })
  } catch {
    // The tokens are gone from this phone either way.
  }
}

// ---- helpers ----

function jwtClaims(token: string): Record<string, unknown> {
  const part = token.split('.')[1]
  if (part === undefined) return {}
  try {
    const padded = part.replace(/-/g, '+').replace(/_/g, '/')
    const json = utf8Text(base64ToBytes(padded))
    const parsed: unknown = JSON.parse(json)
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function claimString(claims: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = claims[key]
    if (typeof value === 'string' && value.length > 0) return value
    if (typeof value === 'number') return String(value)
  }
  return undefined
}
