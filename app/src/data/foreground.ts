import { Device } from 'app-bicingkit'

const listeners = new Set<(active: boolean) => void>()
let active = true
try {
  active = Device.isActive()
} catch {
  active = true
}

Device.setOnActiveChange((next) => {
  active = next
  for (const listener of [...listeners]) listener(next)
})

/** Whether the app is in the foreground. */
export function isActive(): boolean {
  return active
}

/** Told when the app comes to the foreground (`true`) or goes to the background (`false`). */
export function onActiveChange(listener: (active: boolean) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
