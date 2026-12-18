import { NavLink } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { Icon, type IconName } from './Icon'

const TABS: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/discover', label: 'Discover', icon: 'cards' },
  { to: '/matches', label: 'Matches', icon: 'heart' },
  { to: '/chats', label: 'Chats', icon: 'chat' },
  { to: '/profile', label: 'Profile', icon: 'user' },
]

export function BottomNav() {
  const { totalUnread } = useApp()

  return (
    <nav className="bottom-nav" aria-label="Main">
      {TABS.map((tab) => {
        const unread = tab.to === '/chats' ? totalUnread : 0
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            {({ isActive }) => (
              <>
                <span className="nav-icon-wrap">
                  <Icon
                    name={tab.icon}
                    size={22}
                    filled={isActive && (tab.icon === 'heart' || tab.icon === 'chat')}
                    strokeWidth={isActive ? 2.1 : 1.9}
                  />
                  {unread > 0 ? (
                    <span className="nav-badge" aria-hidden="true">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  ) : null}
                </span>
                <span className="nav-label">
                  {tab.label}
                  {unread > 0 ? <span className="sr-only">, {unread} unread</span> : null}
                </span>
              </>
            )}
          </NavLink>
        )
      })}
    </nav>
  )
}
