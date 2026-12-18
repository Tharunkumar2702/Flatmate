import { useCallback, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { setSystemBarsOnDark } from './platform'

type OverlayState = { overlay?: unknown } | null

/**
 * Sheets and modals live in history state, so Android's back gesture (routed through
 * WebView history by the native shell) and the browser Back button close them first.
 */
export function useOverlay() {
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as OverlayState
  const current = typeof state?.overlay === 'string' ? state.overlay : null
  const target = `${location.pathname}${location.search}`

  const open = useCallback(
    (name: string) => {
      navigate(target, { state: { overlay: name }, replace: current !== null })
    },
    [current, navigate, target],
  )

  const close = useCallback(() => {
    if (current === null) return
    const idx = (window.history.state as { idx?: unknown } | null)?.idx
    if (typeof idx === 'number' && idx > 0) navigate(-1)
    else navigate(target, { replace: true, state: null })
  }, [current, navigate, target])

  /** Drops an overlay entry that can no longer render (for example after a reload). */
  const dismiss = useCallback(() => {
    if (current === null) return
    navigate(target, { replace: true, state: null })
  }, [current, navigate, target])

  return { current, open, close, dismiss }
}

/** Steps back when there is in-app history, otherwise replaces with a fallback route. */
export function useSafeBack(fallback: string) {
  const navigate = useNavigate()
  return useCallback(() => {
    const idx = (window.history.state as { idx?: unknown } | null)?.idx
    if (typeof idx === 'number' && idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }, [fallback, navigate])
}

let modalLocks = 0

/** Makes the app behind a modal inert and stops it scrolling while the modal is shown. */
export function useModalLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    const root = document.getElementById('root')
    const html = document.documentElement
    const previous =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    modalLocks += 1
    root?.setAttribute('inert', '')
    html.classList.add('modal-open')
    return () => {
      modalLocks = Math.max(0, modalLocks - 1)
      if (modalLocks === 0) {
        root?.removeAttribute('inert')
        html.classList.remove('modal-open')
      }
      previous?.focus({ preventScroll: true })
    }
  }, [active])
}

/** Dark full-screen surfaces (match moment, call) need light status-bar icons. */
export function useDarkSystemBars(active: boolean) {
  useEffect(() => {
    if (!active) return
    setSystemBarsOnDark(true)
    return () => setSystemBarsOnDark(false)
  }, [active])
}
