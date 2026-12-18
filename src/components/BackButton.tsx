import { platform } from '../utils/platform'
import { Icon } from './Icon'

/** Same position on every platform; only the glyph follows the OS convention. */
export function BackButton({
  onClick,
  label = 'Back',
  className,
}: {
  onClick: () => void
  label?: string
  className?: string
}) {
  return (
    <button
      type="button"
      className={`icon-btn back-btn${className ? ` ${className}` : ''}`}
      onClick={onClick}
      aria-label={label}
    >
      <Icon name={platform === 'ios' ? 'chevron-left' : 'arrow-left'} size={24} strokeWidth={2.1} />
    </button>
  )
}
