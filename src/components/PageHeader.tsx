import type { ReactNode } from 'react'

/** Sticky page title. This is the only element on tab pages that pads for the top safe area. */
export function PageHeader({
  title,
  subtitle,
  leading,
  trailing,
}: {
  title: string
  subtitle?: ReactNode
  leading?: ReactNode
  trailing?: ReactNode
}) {
  return (
    <header className="page-head">
      {leading}
      <div className="page-head-text">
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {trailing}
    </header>
  )
}
