import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AdSlot } from '../components/AdSlot'
import { BottomNav } from '../components/BottomNav'
import { Icon } from '../components/Icon'
import { MatchModal } from '../components/MatchModal'
import { ProfileDetails } from '../components/ProfileDetails'
import { RoleChoice } from '../components/RoleChoice'
import { Sheet } from '../components/Sheet'
import { SwipeDeck, type SwipeDecision, type SwipeDeckHandle } from '../components/SwipeDeck'
import { useApp } from '../context/AppContext'
import { LOOKING_FOR_LABELS, type LookingFor, type UserProfile } from '../types'
import { calculateCompatibility } from '../utils/compatibility'
import { areaLabel, nearbyRadiusKm } from '../utils/geo'
import { useOverlay } from '../utils/overlay'

const DETAILS = 'profile:'

/** Who a viewer in this role sees. Matching itself lives in AppContext and is unchanged. */
function shownPeople(role: LookingFor): string {
  return role === 'room_in_flat' ? 'people posting a flat' : 'people looking for a flatmate'
}

export function Discover() {
  const { profile, discoverQueue, likeProfile, passProfile, saveProfile, openOrCreateChat } =
    useApp()
  const navigate = useNavigate()
  const overlay = useOverlay()
  const deckRef = useRef<SwipeDeckHandle>(null)
  const [exiting, setExiting] = useState<UserProfile[]>([])
  const [inFlight, setInFlight] = useState<ReadonlySet<string>>(() => new Set())
  const [matchedWith, setMatchedWith] = useState<UserProfile | null>(null)
  const [matchOpening, setMatchOpening] = useState(false)
  const [matchError, setMatchError] = useState<string | null>(null)
  const [shownDetails, setShownDetails] = useState<UserProfile | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const timers = useRef<number[]>([])
  const mounted = useRef(false)
  const settled = useRef(new Set<string>())
  const pendingDecision = useRef<{ id: string; decision: SwipeDecision } | null>(null)
  const openOverlay = useRef(overlay.open)
  const roleTitleId = useId()
  const detailsTitleId = useId()

  const cards = useMemo(() => {
    const hidden = new Set(inFlight)
    for (const item of exiting) hidden.add(item.id)
    return discoverQueue.filter((item) => !hidden.has(item.id))
  }, [discoverQueue, exiting, inFlight])
  const cardsRef = useRef(cards)

  const detailsId = overlay.current?.startsWith(DETAILS)
    ? overlay.current.slice(DETAILS.length)
    : null
  const detailsProfile = detailsId ? (cards.find((item) => item.id === detailsId) ?? null) : null
  if (detailsProfile && detailsProfile !== shownDetails) setShownDetails(detailsProfile)

  useEffect(() => {
    openOverlay.current = overlay.open
    cardsRef.current = cards
  })

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      for (const id of timers.current) window.clearTimeout(id)
      timers.current = []
    }
  }, [])

  const later = useCallback((run: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current = timers.current.filter((item) => item !== id)
      if (mounted.current) run()
    }, ms)
    timers.current.push(id)
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 3400)
    return () => window.clearTimeout(id)
  }, [toast])

  // A like that the relay rejected comes back into the queue; say so instead of failing silently.
  useEffect(() => {
    if (settled.current.size === 0) return
    const failed = discoverQueue.some((item) => settled.current.has(item.id))
    settled.current.clear()
    if (failed) setToast('That like didn’t go through. Check your connection and try again.')
  }, [discoverQueue, inFlight])

  // Overlay entries restored from history that can no longer render are dropped in place.
  useEffect(() => {
    const current = overlay.current
    if (!current) return
    const known = current === 'match' || current === 'role' || current === 'area'
    const stale =
      (current === 'match' && !matchedWith) ||
      (current.startsWith(DETAILS) ? !detailsProfile : !known) ||
      ((current === 'role' || current === 'area') && !profile?.lookingFor)
    if (stale) overlay.dismiss()
  }, [overlay, matchedWith, detailsProfile, profile?.lookingFor])

  // Like/Pass inside the details sheet: close the sheet first, then fly the card.
  useEffect(() => {
    if (overlay.current !== null) return
    const pending = pendingDecision.current
    if (!pending) return
    pendingDecision.current = null
    later(() => {
      if (cardsRef.current[0]?.id === pending.id) deckRef.current?.swipe(pending.decision)
    }, 180)
  }, [overlay, later])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (overlay.current || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const target = e.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea, select'))
      ) {
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        deckRef.current?.swipe('pass')
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        deckRef.current?.swipe('like')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [overlay])

  const scoreFor = useCallback(
    (item: UserProfile) => (profile ? calculateCompatibility(profile, item) : 0),
    [profile],
  )

  const onDecide = (target: UserProfile, decision: SwipeDecision, exitMs: number) => {
    setExiting((list) => [target, ...list.filter((item) => item.id !== target.id)])
    later(() => setExiting((list) => list.filter((item) => item.id !== target.id)), exitMs + 60)
    setAnnouncement(decision === 'like' ? `Liked ${target.name}.` : `Passed on ${target.name}.`)

    if (decision === 'pass') {
      passProfile(target.id)
      return
    }

    setInFlight((set) => new Set(set).add(target.id))
    const startedAt = performance.now()
    void likeProfile(target.id)
      .then(
        (result) => result.matched,
        () => false,
      )
      .then((matched) => {
        if (!mounted.current) return
        settled.current.add(target.id)
        setInFlight((set) => {
          const next = new Set(set)
          next.delete(target.id)
          return next
        })
        if (!matched) return
        const wait = Math.max(0, exitMs - (performance.now() - startedAt)) + 120
        later(() => {
          setMatchError(null)
          setMatchOpening(false)
          setMatchedWith(target)
          openOverlay.current('match')
        }, wait)
      })
  }

  if (!profile) {
    return (
      <div className="app-shell">
        <main className="app-main no-nav safe-top-pad">
          <div className="empty-state">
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

  const area = areaLabel(profile.city)
  const radius = nearbyRadiusKm(profile.city)

  const chooseRole = (lookingFor: LookingFor) => {
    if (lookingFor !== profile.lookingFor) {
      saveProfile(
        {
          ...profile,
          lookingFor,
          flatPhotos: lookingFor === 'seeking_flatmate' ? profile.flatPhotos : [],
        },
        true,
      )
      if (profile.lookingFor) setToast(`Now showing ${shownPeople(lookingFor)} near ${area}.`)
    }
    overlay.close()
  }

  if (!profile.lookingFor) {
    return (
      <div className="app-shell">
        <main className="role-screen" aria-labelledby={roleTitleId}>
          <div className="role-screen-art" aria-hidden="true">
            <span className="role-art-card is-back" />
            <span className="role-art-card is-front">
              <Icon name="home" size={30} />
            </span>
            <span className="role-art-pin">
              <Icon name="pin" size={18} />
            </span>
          </div>
          <h1 id={roleTitleId} className="role-screen-title">
            What are you doing right now?
          </h1>
          <p className="role-screen-sub">
            This is not locked at signup. You can change it later from Discover.
          </p>
          <RoleChoice current={null} onChoose={chooseRole} labelledBy={roleTitleId} />
          <p className="role-screen-area">
            <Icon name="pin" size={16} />
            Only people near {area} are shown.
          </p>
        </main>
        <BottomNav />
      </div>
    )
  }

  const role = profile.lookingFor
  const sayHi = async () => {
    if (!matchedWith || matchOpening) return
    setMatchOpening(true)
    setMatchError(null)
    try {
      await openOrCreateChat(matchedWith.id)
      navigate(`/chat/${matchedWith.id}`, { replace: true })
    } catch (err) {
      if (!mounted.current) return
      setMatchOpening(false)
      setMatchError(err instanceof Error ? err.message : 'Could not open this chat.')
    }
  }

  const decideFromSheet = (decision: SwipeDecision) => {
    if (!detailsProfile) return
    pendingDecision.current = { id: detailsProfile.id, decision }
    overlay.close()
  }

  const showDeck = cards.length > 0 || exiting.length > 0

  return (
    <div className="app-shell">
      <main className="discover" aria-label="Discover">
        <header className="discover-head">
          <div className="discover-title-row">
            <h1 className="discover-title">Discover</h1>
            {cards.length > 0 ? (
              <span className="discover-count">{cards.length} left</span>
            ) : null}
          </div>
          <div className="discover-chips">
            <button
              type="button"
              className="chip-btn"
              onClick={() => overlay.open('role')}
              aria-haspopup="dialog"
              aria-label={`${LOOKING_FOR_LABELS[role]}. Change what you are doing`}
            >
              <Icon name={role === 'room_in_flat' ? 'search' : 'home'} size={16} />
              <span className="chip-btn-label">{LOOKING_FOR_LABELS[role]}</span>
              <Icon name="chevron-down" size={14} strokeWidth={2.4} />
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => overlay.open('area')}
              aria-haspopup="dialog"
              aria-label={`Nearby ${profile.city}. See search area`}
            >
              <Icon name="pin" size={16} />
              <span className="chip-btn-label">{area}</span>
              <Icon name="chevron-down" size={14} strokeWidth={2.4} />
            </button>
          </div>
          <AdSlot placement="discover" compact />
        </header>

        <section className="deck-zone" aria-label="Nearby profiles">
          {showDeck ? (
            <SwipeDeck
              ref={deckRef}
              cards={cards}
              exiting={exiting}
              scoreFor={scoreFor}
              onDecide={onDecide}
              onOpenDetails={(item) => overlay.open(`${DETAILS}${item.id}`)}
            />
          ) : (
            <div className="deck-empty">
              <div className="radar" aria-hidden="true">
                <span />
                <span />
                <span />
                <Icon name="pin" size={28} />
              </div>
              <h2>{radius ? `That’s everyone near ${area}` : `We can’t place ${area} yet`}</h2>
              <p>
                {radius
                  ? `You’ve seen all ${shownPeople(role)} within ${radius} km. New people show up here as they join nearby.`
                  : 'Discover only shows people near an area it knows. Update your area to see who is nearby.'}
              </p>
              <div className="deck-empty-actions">
                <Link to="/matches" className="btn btn-primary">
                  See matches
                </Link>
                <button type="button" className="btn btn-secondary" onClick={() => overlay.open('area')}>
                  {radius ? 'Change area' : 'Update area'}
                </button>
              </div>
            </div>
          )}
        </section>

        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
      </main>
      <BottomNav />

      <div className={`toast${toast ? ' is-visible' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>

      <Sheet
        open={detailsProfile !== null}
        onClose={overlay.close}
        labelledBy={detailsTitleId}
        footer={
          <div className="sheet-decide">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => decideFromSheet('pass')}
            >
              <Icon name="x" size={20} strokeWidth={2.4} />
              Pass
            </button>
            <button type="button" className="btn btn-coral" onClick={() => decideFromSheet('like')}>
              <Icon name="heart" size={20} filled strokeWidth={0} />
              Like
            </button>
          </div>
        }
      >
        {shownDetails ? (
          <ProfileDetails
            profile={shownDetails}
            compatibility={scoreFor(shownDetails)}
            titleId={detailsTitleId}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={overlay.current === 'role'}
        onClose={overlay.close}
        title="What are you doing right now?"
      >
        <RoleChoice current={role} onChoose={chooseRole} />
        {role === 'seeking_flatmate' && profile.flatPhotos.length > 0 ? (
          <p className="sheet-note">
            Switching to looking for a flatmate removes your flat photos from your profile.
          </p>
        ) : null}
        <p className="sheet-note">Not locked in. Switch back here any time.</p>
      </Sheet>

      <Sheet
        open={overlay.current === 'area'}
        onClose={overlay.close}
        title="Your area"
        footer={
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={() => navigate('/profile', { replace: true, state: { edit: 'area' } })}
          >
            <Icon name="edit" size={18} />
            Change area
          </button>
        }
      >
        <div className="area-summary">
          <span className="area-summary-icon" aria-hidden="true">
            <Icon name="pin" size={22} />
          </span>
          <div>
            <strong>{profile.city}</strong>
            <span>{radius ? `Within ${radius} km` : 'Not on the map yet'}</span>
          </div>
        </div>
        <p className="sheet-note">
          {radius
            ? `Discover shows only ${shownPeople(role)} within ${radius} km of ${area}. It never widens the search on its own.`
            : `FlatMatch can’t place ${area} yet, so Discover can’t show anyone nearby. Try your neighbourhood and city, like “Indiranagar, Bangalore”.`}
        </p>
      </Sheet>

      {overlay.current === 'match' && matchedWith ? (
        <MatchModal
          me={profile}
          them={matchedWith}
          opening={matchOpening}
          error={matchError}
          onClose={overlay.close}
          onSayHi={() => void sayHi()}
          onViewMatches={() => navigate('/matches', { replace: true })}
        />
      ) : null}
    </div>
  )
}
