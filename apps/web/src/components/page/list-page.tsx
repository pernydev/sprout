import type { ComponentProps, ReactNode } from 'react'
import { NavigationButton } from '@/components/shell/navigation'
import { usePageTitle } from '@/hooks/use-page-title'
import type { Team } from '@/lib/api/client'
import styles from './list-page.module.css'

/** For the empty and error states that fill `ListContent`. */
export const listState = styles.state

/** The frame of a page that lists things: its title and actions, then what the page puts under them. */
export function ListPage({
  title,
  count,
  actions,
  team,
  className,
  children,
  ...props
}: {
  title: string
  count?: ReactNode
  actions?: ReactNode
  /** The team this is a page of. Its own header already has the navigation button. */
  team?: Team
} & Omit<ComponentProps<'div'>, 'title'>) {
  usePageTitle(team ? `${title} · ${team.name}` : title)
  return (
    <div {...props} className={[styles.page, className].filter(Boolean).join(' ')}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          {!team && <NavigationButton />}
          <h1 className={styles.title}>{title}</h1>
          {count !== undefined && (
            <span className={styles.count} aria-live="polite">
              {count}
            </span>
          )}
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      {children}
    </div>
  )
}

/** The part that scrolls. */
export function ListContent({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} className={[styles.content, className].filter(Boolean).join(' ')} />
}
