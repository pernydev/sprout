import { useSyncExternalStore } from 'react'

export interface Toast {
  id: number
  text: string
}

const MOST_SHOWN = 3
let toasts: readonly Toast[] = []
let nextId = 0
const listeners = new Set<() => void>()

function change(next: readonly Toast[]) {
  toasts = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Says that something did not work, wherever on the page someone is by then. The same text is never shown twice at once. */
export function showFailure(text: string) {
  change([...toasts.filter((toast) => toast.text !== text), { id: nextId++, text }].slice(-MOST_SHOWN))
}

export const dismissToast = (id: number) => change(toasts.filter((toast) => toast.id !== id))

export const useToasts = () => useSyncExternalStore(subscribe, () => toasts)
