import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import type { UserProfile } from '../types'
import { calculateCompatibility } from '../utils/compatibility'
import { Icon } from './Icon'
import { ProfileDetails } from './ProfileDetails'
import { Sheet } from './Sheet'

interface MatchDetailModalProps {
  /** Null closes the sheet; the last profile stays visible while it slides away. */
  profile: UserProfile | null
  viewer: UserProfile
  onClose: () => void
}

export function MatchDetailModal({ profile, viewer, onClose }: MatchDetailModalProps) {
  const titleId = useId()
  const navigate = useNavigate()
  const { openOrCreateChat } = useApp()
  const [shown, setShown] = useState(profile)
  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)

  if (profile && profile !== shown) {
    setShown(profile)
    setOpenError(null)
  }

  const sayHi = async () => {
    if (!shown || opening) return
    setOpening(true)
    setOpenError(null)
    try {
      await openOrCreateChat(shown.id)
      navigate(`/chat/${shown.id}`, { replace: true })
    } catch (err) {
      setOpening(false)
      setOpenError(err instanceof Error ? err.message : 'Could not open this chat.')
    }
  }

  return (
    <Sheet
      open={profile !== null}
      onClose={onClose}
      labelledBy={titleId}
      footer={
        <>
          {openError ? (
            <p className="form-error" role="alert">
              {openError}
            </p>
          ) : null}
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void sayHi()}
            disabled={opening || !shown}
          >
            <Icon name="chat" size={20} />
            {opening ? 'Opening chat…' : 'Say hi'}
          </button>
        </>
      }
    >
      {shown ? (
        <ProfileDetails
          profile={shown}
          compatibility={calculateCompatibility(viewer, shown)}
          titleId={titleId}
        />
      ) : null}
    </Sheet>
  )
}
