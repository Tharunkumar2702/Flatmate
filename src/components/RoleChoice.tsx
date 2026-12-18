import { Icon } from './Icon'
import { LOOKING_FOR_LABELS, type LookingFor } from '../types'

const ROLE_ORDER: LookingFor[] = ['room_in_flat', 'seeking_flatmate']

const ROLE_HINTS: Record<LookingFor, string> = {
  room_in_flat: 'See only people posting a flat nearby.',
  seeking_flatmate: 'See only people looking for a flatmate nearby.',
}

export function RoleChoice({
  current,
  onChoose,
  labelledBy,
}: {
  current: LookingFor | null
  onChoose: (role: LookingFor) => void
  labelledBy?: string
}) {
  return (
    <div className="role-choice" role="group" aria-labelledby={labelledBy}>
      {ROLE_ORDER.map((role) => {
        const selected = current === role
        return (
          <button
            key={role}
            type="button"
            className={`role-row${selected ? ' is-selected' : ''}`}
            aria-pressed={selected}
            onClick={() => onChoose(role)}
          >
            <span className="role-row-icon" aria-hidden="true">
              <Icon name={role === 'room_in_flat' ? 'search' : 'home'} size={24} />
            </span>
            <span className="role-row-text">
              <strong>{LOOKING_FOR_LABELS[role]}</strong>
              <span>{ROLE_HINTS[role]}</span>
            </span>
            <span className="role-row-mark" aria-hidden="true">
              <Icon name="check" size={16} strokeWidth={2.6} />
            </span>
          </button>
        )
      })}
    </div>
  )
}
