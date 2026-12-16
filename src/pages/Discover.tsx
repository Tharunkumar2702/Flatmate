import { useCallback, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BottomNav } from '../components/BottomNav'
import { MatchModal } from '../components/MatchModal'
import { SwipeCard } from '../components/SwipeCard'
import { useApp } from '../context/AppContext'
import type { UserProfile } from '../types'
import { calculateCompatibility } from '../utils/compatibility'

export function Discover() {
  const { profile, discoverQueue, likeProfile, passProfile } = useApp()
  const navigate = useNavigate()
  const [exitDirection, setExitDirection] = useState<'like' | 'pass' | null>(null)
  const [feedback, setFeedback] = useState<'like' | 'pass' | null>(null)
  const [matchedWith, setMatchedWith] = useState<UserProfile | null>(null)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const locked = useRef(false)
  const pointerId = useRef<number | null>(null)
  const startX = useRef(0)

  const current = discoverQueue[0] ?? null
  const compatibility = useMemo(() => {
    if (!profile || !current) return 0
    return calculateCompatibility(profile, current)
  }, [profile, current])

  const finishAction = useCallback(
    (action: 'like' | 'pass') => {
      if (!current || locked.current) return
      locked.current = true
      setFeedback(action)
      setExitDirection(action)
      setDragX(0)

      window.setTimeout(() => {
        if (action === 'like') {
          const { matched } = likeProfile(current.id)
          if (matched) setMatchedWith(current)
        } else {
          passProfile(current.id)
        }
        setExitDirection(null)
        setFeedback(null)
        locked.current = false
      }, 380)
    },
    [current, likeProfile, passProfile],
  )

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (locked.current || !current) return
    pointerId.current = e.pointerId
    startX.current = e.clientX
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || pointerId.current !== e.pointerId) return
    setDragX(e.clientX - startX.current)
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== e.pointerId) return
    setDragging(false)
    pointerId.current = null
    if (dragX > 100) finishAction('like')
    else if (dragX < -100) finishAction('pass')
    else setDragX(0)
  }

  if (!profile) {
    return (
      <div className="app-shell">
        <main className="app-main no-nav">
          <div className="empty-deck">
            <h2>Finish your profile first</h2>
            <p>Tell us your preferences so we can find compatible flatmates.</p>
            <Link to="/onboarding" className="btn btn-primary">
              Start onboarding
            </Link>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <main className="app-main">
        <div className="discover-header">
          <h1>Discover</h1>
          <span className="discover-count">
            {discoverQueue.length} left
          </span>
        </div>

        {current ? (
          <>
            <div
              className="deck"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <SwipeCard
                key={current.id}
                profile={current}
                compatibility={compatibility}
                exitDirection={exitDirection}
                feedback={
                  feedback ??
                  (dragX > 60 ? 'like' : dragX < -60 ? 'pass' : null)
                }
                style={
                  exitDirection
                    ? undefined
                    : {
                        transform: `translateX(${dragX}px) rotate(${dragX / 18}deg)`,
                        transition: dragging ? 'none' : 'transform 0.25s ease',
                      }
                }
              />
            </div>
            <div className="action-bar">
              <button
                type="button"
                className="action-btn pass"
                aria-label="Pass"
                onClick={() => finishAction('pass')}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                className="action-btn like"
                aria-label="Like"
                onClick={() => finishAction('like')}
              >
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 20s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 8.2 3.8 3.8 0 0 1 19 10.8C19 15.6 12 20 12 20z" />
                </svg>
              </button>
            </div>
          </>
        ) : (
          <div className="empty-deck">
            <h2>You&apos;re all caught up</h2>
            <p>
              No more profiles right now. Check your matches or tweak preferences
              to reshuffle later.
            </p>
            <Link to="/matches" className="btn btn-secondary">
              See matches
            </Link>
          </div>
        )}
      </main>
      <BottomNav />

      {matchedWith && (
        <MatchModal
          me={profile}
          them={matchedWith}
          onClose={() => setMatchedWith(null)}
          onViewMatches={() => {
            setMatchedWith(null)
            navigate('/matches')
          }}
        />
      )}
    </div>
  )
}
