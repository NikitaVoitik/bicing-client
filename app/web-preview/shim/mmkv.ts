// `nitro-mmkv` in memory. Each store starts from the seed the preview server put in the page, and is gone on reload.
import { seed } from './env'

type Value = string | number | boolean | ArrayBuffer

const stores = new Map<string, Map<string, Value>>()

function open(id: string): Map<string, Value> {
  let store = stores.get(id)
  if (store === undefined) {
    store = new Map<string, Value>(Object.entries(seed.stores[id] ?? {}))
    stores.set(id, store)
  }
  return store
}

export class MMKV {
  readonly id: string
  private readonly data: Map<string, Value>
  constructor(configuration?: { id?: string }) {
    this.id = configuration?.id ?? 'mmkv.default'
    this.data = open(this.id)
  }
  get length(): number {
    return this.data.size
  }
  get byteSize(): number {
    let bytes = 0
    for (const [key, value] of this.data) bytes += key.length + (typeof value === 'string' ? value.length : value instanceof ArrayBuffer ? value.byteLength : 8)
    return bytes
  }
  set(key: string, value: Value): void {
    this.data.set(key, value)
  }
  getString(key: string): string | undefined {
    const value = this.data.get(key)
    return typeof value === 'string' ? value : undefined
  }
  getNumber(key: string): number | undefined {
    const value = this.data.get(key)
    return typeof value === 'number' ? value : undefined
  }
  getBoolean(key: string): boolean | undefined {
    const value = this.data.get(key)
    return typeof value === 'boolean' ? value : undefined
  }
  getBuffer(key: string): ArrayBuffer | undefined {
    const value = this.data.get(key)
    return value instanceof ArrayBuffer ? value : undefined
  }
  contains(key: string): boolean {
    return this.data.has(key)
  }
  remove(key: string): boolean {
    return this.data.delete(key)
  }
  delete(key: string): boolean {
    return this.data.delete(key)
  }
  getAllKeys(): string[] {
    return [...this.data.keys()]
  }
  clearAll(): void {
    this.data.clear()
  }
  trim(): void {}
}

export function createMMKV(configuration?: { id?: string }): MMKV {
  return new MMKV(configuration)
}
