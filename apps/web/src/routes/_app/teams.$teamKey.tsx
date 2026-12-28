import { Search01Icon } from '@hugeicons/core-free-icons'
import { useLocation, Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { NavigationButton } from '@/components/shell/navigation'
import { ErrorState } from '@/components/ui/error-state'
import { EmptyState } from '@/components/ui/empty-state/empty-state'
import styles from '@/components/teams/team-pages.module.css'
import { Icon } from '@/components/ui/lib/icons'
import { TeamIcon } from '@/components/teams/team-icon'
import { TeamMenu } from '@/components/teams/team-menu'
import { ButtonLink } from '@/components/ui/button-link'
import { SkeletonBlock } from '@/components/ui/skeleton-block'
import { usePageTitle } from '@/hooks/use-page-title'
import { useSyncStatus, useTeam } from '@/lib/sync'

/** Wraps every page under `/teams/$teamKey`, so each can assume the team exists. */
export const Route = createFileRoute('/_app/teams/$teamKey')({
  component: TeamLayout,
})

function TeamLayout() {
  const { teamKey } = Route.useParams()
  const path = useLocation({ select: location => location.pathname })
  const team = useTeam(teamKey)
  const { error, retry } = useSyncStatus()
  usePageTitle(team === null ? 'Team not found' : undefined)

  if (team === undefined) {
    return (
      <>
        <div className="pl-4 md:hidden"><NavigationButton /></div>
        {error ? (
          <div className="m-auto w-full"><ErrorState title="This team could not be loaded" onRetry={retry} /></div>
        ) : (
          <div className={styles.loading}>
            <SkeletonBlock label="Loading team" className="h-4 w-40" />
          </div>
        )}
      </>
    )
  }
  if (team === null) {
    return (
      <>
        <div className="pl-4 md:hidden"><NavigationButton /></div>
        <EmptyState
          className="m-auto"
          icon={<Icon icon={Search01Icon} size={20} />}
          title="Team not found"
          description="This team does not exist, or you no longer have access to it."
          action={
            <ButtonLink data-primary to="/inbox">
              Go to inbox
            </ButtonLink>
          }
        />
      </>
    )
  }
  return (
    <>
      <header className={styles.bar}>
        <NavigationButton />
        <div className={styles.identity}><TeamIcon team={team} /><span className="truncate">{team.name}</span><TeamMenu key={team.id} team={team} /></div>
        <nav aria-label="Team" className={styles.tabs}>
          {([
            ['Issues', '/teams/$teamKey/issues'],
            ['Projects', '/teams/$teamKey/projects'],
            ['Triage', '/teams/$teamKey/triage'],
            ['Docs', '/teams/$teamKey/docs'],
            ['Settings', '/teams/$teamKey/settings'],
          ] as const).map(([label, to]) => (
            <Link key={to} to={to} params={{ teamKey }} activeOptions={{ exact: true }} className={styles.tab}>{label}</Link>
          ))}
        </nav>
      </header>
      <div key={path} className={styles.outlet}><Outlet /></div>
    </>
  )
}
