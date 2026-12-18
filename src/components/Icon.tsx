import type { ReactNode } from 'react'

export type IconName =
  | 'heart'
  | 'x'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-down'
  | 'chevron-up'
  | 'arrow-left'
  | 'pin'
  | 'home'
  | 'search'
  | 'wallet'
  | 'moon'
  | 'sun'
  | 'clock'
  | 'utensils'
  | 'smoke'
  | 'glass'
  | 'sparkle'
  | 'users'
  | 'lock'
  | 'shield'
  | 'chat'
  | 'phone'
  | 'send'
  | 'check'
  | 'info'
  | 'cards'
  | 'user'
  | 'crown'
  | 'edit'
  | 'refresh'
  | 'trash'
  | 'image'

const PATHS: Record<IconName, ReactNode> = {
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />,
  x: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  'chevron-left': <path d="M14.5 5.5 8 12l6.5 6.5" />,
  'chevron-right': <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  'chevron-down': <path d="M6 9.5l6 6 6-6" />,
  'chevron-up': <path d="M6 14.5l6-6 6 6" />,
  'arrow-left': <path d="M19 12H5.5M11.5 5.5 5 12l6.5 6.5" />,
  pin: (
    <>
      <path d="M12 21s-6.5-5.7-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 15.3 12 21 12 21z" />
      <circle cx="12" cy="9.8" r="2.4" />
    </>
  ),
  home: <path d="M4 10.6 12 4l8 6.6V19a1.5 1.5 0 0 1-1.5 1.5h-4v-5.5h-5v5.5h-4A1.5 1.5 0 0 1 4 19z" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.2" />
      <path d="M20 20l-4.6-4.6" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" />
      <path d="M20 9.5h-3.5a2.5 2.5 0 0 0 0 5H20" />
    </>
  ),
  moon: <path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.2 6.2 0 0 0 10.1 10.1z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="3.8" />
      <path d="M12 2.8v2M12 19.2v2M4.6 4.6 6 6M18 18l1.4 1.4M2.8 12h2M19.2 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  utensils: <path d="M7 3.5v17M4.5 3.5V8a2.5 2.5 0 0 0 5 0V3.5M17 20.5v-17c-2.2.8-3.3 3.6-3.3 7.2 0 1.6.8 2.3 1.8 2.3H17" />,
  smoke: <path d="M3 14h13v3.5H3zM18.5 14v3.5M21 14v3.5M18.5 10.5c0-1.6 2.5-1.6 2.5-3.5" />,
  glass: <path d="M7 3.5h10l-.9 6.3a4.1 4.1 0 0 1-8.2 0zM12 14.3v6.2M8.5 20.5h7" />,
  sparkle: (
    <>
      <path d="M11 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z" />
      <path d="M18.5 15.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19.5c.7-3.3 2.9-5.2 5.5-5.2s4.8 1.9 5.5 5.2" />
      <circle cx="17" cy="9.5" r="2.5" />
      <path d="M16.2 14.4c2.2.2 3.7 1.9 4.3 4.6" />
    </>
  ),
  lock: (
    <>
      <path d="M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5z" />
      <path d="M8.5 10.5v-3a3.5 3.5 0 0 1 7 0v3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5l7 2.8v5.1c0 4.3-2.9 7.9-7 9.1-4.1-1.2-7-4.8-7-9.1V6.3z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
  chat: <path d="M5 6.8a2.6 2.6 0 0 1 2.6-2.6h8.8A2.6 2.6 0 0 1 19 6.8v6.4a2.6 2.6 0 0 1-2.6 2.6h-5.6l-4.6 3.8v-3.8h-.6A2.6 2.6 0 0 1 5 13.2z" />,
  phone: <path d="M7.2 3.8h2.6l1.4 4-2 1.4a11.5 11.5 0 0 0 5.6 5.6l1.4-2 4 1.4v2.6a2 2 0 0 1-2.1 2A15.8 15.8 0 0 1 5.2 5.9a2 2 0 0 1 2-2.1z" />,
  send: <path d="M20.5 3.5 10 14M20.5 3.5l-6.5 17-4-6.5-6.5-4z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 7.8v.01" />
    </>
  ),
  cards: (
    <>
      <path d="M9.5 3.5h8a2 2 0 0 1 2 2V16a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2z" />
      <path d="M4.5 7v11a2.5 2.5 0 0 0 2.5 2.5h8.5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.3" r="3.6" />
      <path d="M5 20c1.2-3.6 3.9-5.4 7-5.4s5.8 1.8 7 5.4" />
    </>
  ),
  crown: <path d="M4 8l4 3.5L12 5l4 6.5L20 8l-1.5 10h-13zM6 21h12" />,
  edit: <path d="M15.5 4.5l4 4L9 19H5v-4zM13.5 6.5l4 4" />,
  refresh: <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.2h-4.2" />,
  trash: <path d="M5 7h14M9.5 7V5h5v2M7 7l.8 12.5a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4L17 7" />,
  image: (
    <>
      <path d="M6.5 4.5h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2z" />
      <path d="M4.5 16l4.5-4.5 3.5 3.5 2.5-2.5 4.5 4.5" />
      <circle cx="15.5" cy="9" r="1.5" />
    </>
  ),
}

export function Icon({
  name,
  size = 20,
  filled = false,
  strokeWidth = 1.9,
  className,
}: {
  name: IconName
  size?: number
  filled?: boolean
  strokeWidth?: number
  className?: string
}) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  )
}
