import { type RefObject, useEffect } from 'react'

// closes whatever's open (a menu or a confirm strip) on Escape, or on a press anywhere outside it.
// Escape also hands keyboard focus back to the button that opened it, so nobody loses their place,
// whereas a click elsewhere leaves focus wherever they clicked.
export function useDismissable(isOpen: boolean, containerRef: RefObject<HTMLElement | null>, close: () => void, opener: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      close()
      opener.current?.focus()
    }
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) close()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [isOpen, containerRef, close, opener])
}
