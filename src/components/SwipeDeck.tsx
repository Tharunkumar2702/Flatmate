import {
  useEffect,
  useImperativeHandle,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from 'react'
import type { UserProfile } from '../types'
import { Icon } from './Icon'
import { SwipeCard } from './SwipeCard'

export type SwipeDecision = 'like' | 'pass'

export interface SwipeDeckHandle {
  swipe: (decision: SwipeDecision) => void
}

interface SwipeDeckProps {
  ref?: Ref<SwipeDeckHandle>
  /** Undecided profiles, top card first. Only the first three are rendered. */
  cards: UserProfile[]
  /** Decided cards still flying off screen, newest first. */
  exiting: UserProfile[]
  scoreFor: (profile: UserProfile) => number
  onDecide: (profile: UserProfile, decision: SwipeDecision, exitMs: number) => void
  onOpenDetails: (profile: UserProfile) => void
}

interface Gesture {
  pointerId: number
  el: HTMLElement
  profile: UserProfile
  startX: number
  startY: number
  dx: number
  dy: number
  width: number
  height: number
  rotateSign: number
  reduce: boolean
  dragging: boolean
  samples: Array<{ x: number; t: number }>
  likeStamp: HTMLElement | null
  passStamp: HTMLElement | null
  below: HTMLElement[]
}

const SLOP_PX = 8
const COMMIT_RATIO = 0.3
const COMMIT_VELOCITY = 0.5
const MIN_FLING_PX = 32
const MAX_ROTATION = 12
const STACK_SCALE_STEP = 0.06
const STACK_PEEK_PX = 10
const SNAP_BACK = 'cubic-bezier(0.34, 1.36, 0.64, 1)'
const FLY_OUT = 'cubic-bezier(0.3, 0.55, 0.45, 1)'

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Same geometry as `.deck-card[data-depth]` in CSS, so cards hand over without a jump. */
function stackTransform(depth: number, height: number): string {
  const scale = 1 - STACK_SCALE_STEP * depth
  const lift = depth * ((STACK_SCALE_STEP / 2) * height + STACK_PEEK_PX)
  return `translate3d(0, ${-lift}px, 0) scale(${scale})`
}

function releaseVelocity(samples: Gesture['samples'], releasedAt: number): number {
  const last = samples[samples.length - 1]
  const first = samples[0]
  if (!last || !first || last === first || releasedAt - last.t > 80) return 0
  const dt = last.t - first.t
  return dt > 0 ? (last.x - first.x) / dt : 0
}

export function SwipeDeck({
  ref,
  cards,
  exiting,
  scoreFor,
  onDecide,
  onOpenDetails,
}: SwipeDeckProps) {
  const deckRef = useRef<HTMLDivElement>(null)
  const likeRef = useRef<HTMLButtonElement>(null)
  const passRef = useRef<HTMLButtonElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const frame = useRef(0)
  const suppressClick = useRef(false)
  const latest = useRef({ cards, onDecide })

  useEffect(() => {
    latest.current = { cards, onDecide }
  })

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current)
    },
    [],
  )

  const setButtonScale = (button: HTMLButtonElement | null, progress: number) => {
    if (!button) return
    button.style.transform = progress > 0 ? `scale(${1 + 0.16 * progress})` : ''
  }

  const paint = () => {
    frame.current = 0
    const g = gesture.current
    if (!g || !g.dragging) return
    const progress = Math.min(1, Math.abs(g.dx) / (g.width * COMMIT_RATIO))
    const rotation = g.reduce
      ? 0
      : clamp((g.dx / g.width) * 20 * g.rotateSign, -MAX_ROTATION, MAX_ROTATION)
    g.el.style.transform = `translate3d(${g.dx}px, ${g.dy * 0.35}px, 0) rotate(${rotation}deg)`
    if (g.likeStamp) g.likeStamp.style.opacity = g.dx > 0 ? String(progress) : '0'
    if (g.passStamp) g.passStamp.style.opacity = g.dx < 0 ? String(progress) : '0'
    g.below.forEach((card, index) => {
      card.style.transform = stackTransform(index + 1 - progress, g.height)
    })
    setButtonScale(likeRef.current, g.dx > 0 ? progress : 0)
    setButtonScale(passRef.current, g.dx < 0 ? progress : 0)
  }

  const promoteStack = () => {
    const deck = deckRef.current
    if (!deck) return
    const behind = deck.querySelectorAll<HTMLElement>(
      '.deck-card[data-depth="1"], .deck-card[data-depth="2"]',
    )
    behind.forEach((card) => {
      card.style.transition = ''
      card.style.transform = ''
      card.dataset.depth = String(Number(card.dataset.depth) - 1)
    })
  }

  const flyOut = (
    el: HTMLElement,
    profile: UserProfile,
    decision: SwipeDecision,
    from?: { dx: number; dy: number; vx: number; rotateSign: number },
  ) => {
    const sign = decision === 'like' ? 1 : -1
    const stamp = el.querySelector<HTMLElement>(`.swipe-stamp.${decision}`)
    const other = el.querySelector<HTMLElement>(
      `.swipe-stamp.${decision === 'like' ? 'pass' : 'like'}`,
    )
    if (other) other.style.opacity = '0'
    if (stamp) {
      stamp.style.transition = 'opacity 120ms linear'
      stamp.style.opacity = '1'
    }

    let duration: number
    if (prefersReducedMotion()) {
      duration = 200
      el.style.transition = `opacity ${duration}ms linear`
      el.style.opacity = '0'
    } else {
      const width = el.offsetWidth
      const startX = from?.dx ?? 0
      const endX = sign * (window.innerWidth / 2 + width)
      const speed = Math.max(Math.abs(from?.vx ?? 0), 1.4)
      duration = Math.round(clamp(Math.abs(endX - startX) / speed, 220, 420))
      const endY = from ? from.dy * 0.5 : -24
      const endRotation = sign * (MAX_ROTATION + 6) * (from?.rotateSign ?? 1)
      el.style.transition = `transform ${duration}ms ${FLY_OUT}`
      el.style.transform = `translate3d(${endX}px, ${endY}px, 0) rotate(${endRotation}deg)`
    }

    el.dataset.depth = 'exit'
    el.setAttribute('inert', '')
    promoteStack()
    setButtonScale(likeRef.current, 0)
    setButtonScale(passRef.current, 0)
    latest.current.onDecide(profile, decision, duration)
  }

  const settle = (g: Gesture) => {
    g.el.style.transition = g.reduce ? 'transform 160ms ease-out' : `transform 520ms ${SNAP_BACK}`
    g.el.style.transform = ''
    for (const stamp of [g.likeStamp, g.passStamp]) {
      if (!stamp) continue
      stamp.style.transition = 'opacity 180ms ease-out'
      stamp.style.opacity = ''
    }
    for (const card of g.below) {
      card.style.transition = ''
      card.style.transform = ''
    }
    setButtonScale(likeRef.current, 0)
    setButtonScale(passRef.current, 0)
  }

  const beginDrag = (g: Gesture) => {
    g.dragging = true
    suppressClick.current = true
    try {
      g.el.setPointerCapture(g.pointerId)
    } catch {
      // The pointer may already be gone; the drag still ends on pointerup/cancel.
    }
    g.width = g.el.offsetWidth || 1
    g.height = g.el.offsetHeight || 1
    const rect = g.el.getBoundingClientRect()
    g.rotateSign = g.startY - rect.top < rect.height * 0.62 ? 1 : -1
    g.reduce = prefersReducedMotion()
    g.likeStamp = g.el.querySelector<HTMLElement>('.swipe-stamp.like')
    g.passStamp = g.el.querySelector<HTMLElement>('.swipe-stamp.pass')
    g.below = Array.from(
      deckRef.current?.querySelectorAll<HTMLElement>(
        '.deck-card[data-depth="1"], .deck-card[data-depth="2"]',
      ) ?? [],
    ).sort((a, b) => Number(a.dataset.depth) - Number(b.dataset.depth))
    g.el.style.transition = 'none'
    g.el.classList.add('is-dragging')
    for (const card of g.below) card.style.transition = 'none'
    for (const stamp of [g.likeStamp, g.passStamp]) {
      if (stamp) stamp.style.transition = 'none'
    }
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (gesture.current) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const el = e.currentTarget
    if (el.dataset.depth !== '0') return
    const profile = latest.current.cards.find((card) => card.id === el.dataset.id)
    if (!profile) return
    gesture.current = {
      pointerId: e.pointerId,
      el,
      profile,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      width: 1,
      height: 1,
      rotateSign: 1,
      reduce: false,
      dragging: false,
      samples: [{ x: e.clientX, t: e.timeStamp }],
      likeStamp: null,
      passStamp: null,
      below: [],
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY
    if (!g.dragging) {
      if (Math.hypot(dx, dy) < SLOP_PX) return
      beginDrag(g)
    }
    g.dx = dx
    g.dy = dy
    g.samples.push({ x: e.clientX, t: e.timeStamp })
    while (g.samples.length > 2 && e.timeStamp - g.samples[0].t > 100) g.samples.shift()
    if (!frame.current) frame.current = requestAnimationFrame(paint)
  }

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    if (frame.current) {
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
    if (!g.dragging) return
    window.setTimeout(() => {
      suppressClick.current = false
    }, 0)
    g.el.classList.remove('is-dragging')
    const vx = releaseVelocity(g.samples, e.timeStamp)
    const far = Math.abs(g.dx) > g.width * COMMIT_RATIO
    const fling =
      Math.abs(vx) > COMMIT_VELOCITY &&
      Math.abs(g.dx) > MIN_FLING_PX &&
      Math.sign(vx) === Math.sign(g.dx)
    if (e.type === 'pointerup' && (far || fling)) {
      flyOut(g.el, g.profile, g.dx > 0 ? 'like' : 'pass', {
        dx: g.dx,
        dy: g.dy,
        vx,
        rotateSign: g.rotateSign,
      })
    } else {
      settle(g)
    }
  }

  const onClickCapture = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressClick.current) return
    e.preventDefault()
    e.stopPropagation()
  }

  const swipe = (decision: SwipeDecision) => {
    if (gesture.current?.dragging) return
    const el = deckRef.current?.querySelector<HTMLElement>('.deck-card[data-depth="0"]')
    if (!el) return
    const profile = latest.current.cards.find((card) => card.id === el.dataset.id)
    if (!profile) return
    gesture.current = null
    flyOut(el, profile, decision)
  }

  useImperativeHandle(ref, () => ({ swipe }))

  const stack = cards.slice(0, 3)
  const top = stack[0] ?? null
  const items: Array<{ profile: UserProfile; depth: number | 'exit' }> = [
    ...stack.map((profile, depth) => ({ profile, depth })).reverse(),
    ...exiting.map((profile) => ({ profile, depth: 'exit' as const })),
  ]

  return (
    <div className="deck-wrap">
      <div className="deck" ref={deckRef} onClickCapture={onClickCapture}>
        {items.map(({ profile, depth }) => (
          <div
            key={profile.id}
            className="deck-card"
            data-id={profile.id}
            data-depth={depth}
            inert={depth !== 0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          >
            <SwipeCard
              profile={profile}
              compatibility={scoreFor(profile)}
              onOpenDetails={depth === 0 ? () => onOpenDetails(profile) : undefined}
            />
          </div>
        ))}
      </div>

      <div className="deck-actions">
        <button
          ref={passRef}
          type="button"
          className="deck-btn is-pass"
          aria-label={top ? `Pass on ${top.name}` : 'Pass'}
          disabled={!top}
          onClick={() => swipe('pass')}
        >
          <Icon name="x" size={30} strokeWidth={2.6} />
        </button>
        <button
          type="button"
          className="deck-btn is-info"
          aria-label={top ? `Open ${top.name}'s full profile` : 'Open full profile'}
          aria-haspopup="dialog"
          disabled={!top}
          onClick={() => {
            if (top) onOpenDetails(top)
          }}
        >
          <Icon name="info" size={22} strokeWidth={2.1} />
        </button>
        <button
          ref={likeRef}
          type="button"
          className="deck-btn is-like"
          aria-label={top ? `Like ${top.name}` : 'Like'}
          disabled={!top}
          onClick={() => swipe('like')}
        >
          <Icon name="heart" size={30} filled strokeWidth={0} />
        </button>
      </div>
    </div>
  )
}
