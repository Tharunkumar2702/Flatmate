import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'

export function AdSlot({ placement, compact = false }: { placement: string; compact?: boolean }) {
  const { isPremium } = useApp()
  if (isPremium) return null

  return (
    <aside className={`ad-slot${compact ? ' is-compact' : ''}`} aria-label="Sponsored">
      <span className="ad-label">Sponsored</span>
      <p>Find furniture that fits a shared flat. Premium removes ads.</p>
      <Link to="/premium">{placement === 'chat' ? 'Go ad-free' : 'See Premium'}</Link>
    </aside>
  )
}
