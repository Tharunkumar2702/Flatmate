import { NavLink } from 'react-router-dom'
import { useApp } from '../context/AppContext'

export function BottomNav() {
  const { totalUnread } = useApp()

  return (
    <nav className="bottom-nav" aria-label="Main">
      <NavLink
        to="/discover"
        className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M8 10h8M8 14h5" strokeLinecap="round" />
        </svg>
        Discover
      </NavLink>
      <NavLink
        to="/matches"
        className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            d="M12 20s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 8.2 3.8 3.8 0 0 1 19 10.8C19 15.6 12 20 12 20z"
            strokeLinejoin="round"
          />
        </svg>
        Matches
      </NavLink>
      <NavLink
        to="/chats"
        className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
      >
        <span className="nav-icon-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path
              d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7A2.5 2.5 0 0 1 16.5 16H10l-4 3v-3H7.5A2.5 2.5 0 0 1 5 13.5v-7z"
              strokeLinejoin="round"
            />
          </svg>
          {totalUnread > 0 ? (
            <span className="nav-badge" aria-label={`${totalUnread} unread`}>
              {totalUnread > 9 ? '9+' : totalUnread}
            </span>
          ) : null}
        </span>
        Chats
      </NavLink>
      <NavLink
        to="/profile"
        className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 19c1.5-3.5 4-5 7-5s5.5 1.5 7 5" strokeLinecap="round" />
        </svg>
        Profile
      </NavLink>
    </nav>
  )
}
