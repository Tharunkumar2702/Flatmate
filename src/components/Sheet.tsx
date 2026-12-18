import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useModalLock } from '../utils/overlay'
import { Icon } from './Icon'

const DISMISS_DISTANCE = 110
const DISMISS_VELOCITY = 0.55
const LEAVE_MS = 260

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: string
  /** Id of a heading inside the body, used when the sheet has no visible title. */
  labelledBy?: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}

export function Sheet({ open, onClose, title, labelledBy, children, footer, className }: SheetProps) {
  const titleId = useId()
  const [present, setPresent] = useState(open)
  const [leaving, setLeaving] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; y0: number; t0: number; dy: number } | null>(null)
  const frame = useRef(0)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  })

  if (open && (!present || leaving)) {
    setPresent(true)
    setLeaving(false)
  }
  if (!open && present && !leaving) {
    setLeaving(true)
  }

  useModalLock(present)

  useEffect(() => {
    if (!leaving) return
    const id = window.setTimeout(() => {
      setPresent(false)
      setLeaving(false)
    }, LEAVE_MS)
    return () => window.clearTimeout(id)
  }, [leaving])

  useEffect(() => {
    if (!present || leaving) return
    panelRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [present, leaving])

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  if (!present) return null

  const onGrabDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if ((e.target as Element).closest('button, a')) return
    drag.current = { id: e.pointerId, y0: e.clientY, t0: e.timeStamp, dy: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
    const panel = panelRef.current
    if (panel) panel.style.transition = 'none'
  }

  const onGrabMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const raw = e.clientY - d.y0
    d.dy = raw > 0 ? raw : raw * 0.15
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const panel = panelRef.current
      if (panel) panel.style.transform = `translate3d(0, ${d.dy}px, 0)`
    })
  }

  const onGrabEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    cancelAnimationFrame(frame.current)
    const panel = panelRef.current
    if (!panel) return
    const velocity = d.dy / Math.max(1, e.timeStamp - d.t0)
    const dismiss =
      e.type !== 'pointercancel' &&
      (d.dy > DISMISS_DISTANCE || (velocity > DISMISS_VELOCITY && d.dy > 24))
    if (dismiss) {
      panel.style.transition = `transform ${LEAVE_MS}ms cubic-bezier(0.3, 0, 0.8, 0.15)`
      panel.style.transform = 'translate3d(0, 105%, 0)'
      onClose()
      return
    }
    panel.style.transition = 'transform 320ms var(--ease-out)'
    panel.style.transform = ''
  }

  return createPortal(
    <div className={`sheet-root${leaving ? ' is-leaving' : ''}`}>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className={`sheet-panel${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : labelledBy}
        tabIndex={-1}
      >
        <div
          className="sheet-grab"
          onPointerDown={onGrabDown}
          onPointerMove={onGrabMove}
          onPointerUp={onGrabEnd}
          onPointerCancel={onGrabEnd}
        >
          <span className="sheet-handle" aria-hidden="true" />
          <div className="sheet-head">
            {title ? (
              <h2 id={titleId} className="sheet-title">
                {title}
              </h2>
            ) : (
              <span />
            )}
            <button type="button" className="icon-btn sheet-close" onClick={onClose} aria-label="Close">
              <Icon name="x" size={20} strokeWidth={2.2} />
            </button>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
        {footer ? <div className="sheet-footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}
