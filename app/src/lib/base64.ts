const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
let lookup: Uint8Array | undefined

/** Base64 text to bytes. Hermes has no `atob` to rely on. Anything that is not base64 (line breaks, a data-URL head) is skipped. */
export function base64ToBytes(text: string): ArrayBuffer {
  if (lookup === undefined) {
    lookup = new Uint8Array(128).fill(255)
    for (let index = 0; index < ALPHABET.length; index += 1) lookup[ALPHABET.charCodeAt(index)] = index
  }
  const comma = text.startsWith('data:') ? text.indexOf(',') + 1 : 0
  const out = new Uint8Array(Math.floor(((text.length - comma) * 3) / 4))
  let length = 0
  let buffer = 0
  let bits = 0
  for (let index = comma; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    const value = code < 128 ? lookup[code] : 255
    if (value === undefined || value === 255) continue
    buffer = (buffer << 6) | value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out[length] = (buffer >> bits) & 0xff
      length += 1
    }
  }
  return out.buffer.slice(0, length)
}

/** UTF-8 bytes of a string. Hermes has no TextEncoder to rely on. */
export function utf8Bytes(text: string): number[] {
  const out: number[] = []
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    if (code < 0x80) out.push(code)
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 63))
    else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
    else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
  }
  return out
}

/** A string from UTF-8 bytes. Invalid sequences become U+FFFD. */
export function utf8Text(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let out = ''
  let index = 0
  while (index < bytes.length) {
    const first = bytes[index] ?? 0
    let code = 0xfffd
    let size = 1
    if (first < 0x80) code = first
    else if (first >= 0xc0 && first < 0xe0) {
      code = ((first & 31) << 6) | ((bytes[index + 1] ?? 0) & 63)
      size = 2
    } else if (first >= 0xe0 && first < 0xf0) {
      code = ((first & 15) << 12) | (((bytes[index + 1] ?? 0) & 63) << 6) | ((bytes[index + 2] ?? 0) & 63)
      size = 3
    } else if (first >= 0xf0) {
      code = ((first & 7) << 18) | (((bytes[index + 1] ?? 0) & 63) << 12) | (((bytes[index + 2] ?? 0) & 63) << 6) | ((bytes[index + 3] ?? 0) & 63)
      size = 4
    }
    out += String.fromCodePoint(code > 0x10ffff ? 0xfffd : code)
    index += size
  }
  return out
}

/** Base64 of a string's UTF-8 bytes. */
export function toBase64(text: string): string {
  const bytes = utf8Bytes(text)
  let out = ''
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0
    const b = bytes[index + 1]
    const c = bytes[index + 2]
    const triple = (a << 16) | ((b ?? 0) << 8) | (c ?? 0)
    out += ALPHABET[(triple >> 18) & 63]
    out += ALPHABET[(triple >> 12) & 63]
    out += b === undefined ? '=' : ALPHABET[(triple >> 6) & 63]
    out += c === undefined ? '=' : ALPHABET[triple & 63]
  }
  return out
}
