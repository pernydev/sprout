import { useEffect, type RefObject } from 'react'

const BUSY = 'input, textarea, [contenteditable="true"], [role="menu"], [role="dialog"]'

/** "/" jumps to the page's search field, unless someone is typing or has a menu or dialog open. */
export function useSearchShortcut(field: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      if ((event.target as HTMLElement | null)?.closest(BUSY)) return
      event.preventDefault()
      field.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [field])
}
