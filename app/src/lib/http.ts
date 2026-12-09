/** A non-2xx answer. `body` is the parsed JSON when there was any, else the text. */
export class HttpError extends Error {
  readonly status: number
  readonly body: unknown
  constructor(status: number, body: unknown, message: string) {
    super(message)
    this.status = status
    this.body = body
  }
}

/** No answer at all (offline, DNS, timeout). */
export class NetworkError extends Error {}

export type RequestOptions = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; headers?: Record<string, string>; body?: string; timeoutMs?: number }

/** `application/x-www-form-urlencoded` without relying on URLSearchParams. */
export function formBody(fields: Record<string, string>): string {
  return Object.keys(fields)
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(fields[key] ?? '')}`)
    .join('&')
}

/** Fetches and parses JSON. Throws `HttpError` for non-2xx answers and `NetworkError` when nothing came back. */
export async function requestJson<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 20000)
  let response: Awaited<ReturnType<typeof fetch>>
  try {
    response = await fetch(url, { method: options.method ?? 'GET', headers: { Accept: 'application/json', ...options.headers }, body: options.body, signal: controller.signal })
  } catch (error) {
    throw new NetworkError(error instanceof Error ? error.message : 'No connection')
  } finally {
    clearTimeout(timer)
  }
  const text = await response.text()
  let body: unknown = text
  if (text.length > 0) {
    try {
      body = JSON.parse(text)
    } catch {
      body = text
    }
  } else body = undefined
  if (response.ok === false) throw new HttpError(response.status, body, serverMessage(body) ?? `HTTP ${response.status}`)
  return body as T
}

/** The human message in an error body, when the server sent one. */
export function serverMessage(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const record = body as Record<string, unknown>
  for (const key of ['message', 'error_description', 'errorMessage', 'error']) {
    const value = record[key]
    if (typeof value === 'string' && value.length > 0) return value
  }
  return undefined
}

/** A short line for the owner: what went wrong, without internals. */
export function errorLine(error: unknown): string {
  if (error instanceof NetworkError) return 'No connection'
  if (error instanceof HttpError) return error.message
  return 'Something went wrong'
}
