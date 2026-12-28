import { PlusSignIcon, Search01Icon, Task01Icon } from '@hugeicons/core-free-icons'
import { IssueToolbar, useIssueFilters } from '@/components/issues/issue-filters'
import { IssueList } from '@/components/issues/issue-list'
import { DetailSection } from '@/components/page/detail-page'
import { Button } from '@/components/ui/button/button'
import { EmptyState } from '@/components/ui/empty-state/empty-state'
import { Icon } from '@/components/ui/lib/icons'
import type { Issue } from '@/lib/types'
import styles from './project-issues.module.css'

/** The project's issues, with the same rows, groups, search and filters as the Issues page. */
export function ProjectIssues({ issues, onCreate }: { issues: Issue[]; onCreate: (statusId?: string) => void }) {
  const filters = useIssueFilters(issues)

  let body
  if (issues.length === 0) {
    body = (
      <EmptyState
        className={styles.sectionState}
        icon={<Icon icon={Task01Icon} size={20} />}
        title="No issues in this project yet"
        description="Create one here, or set this project on an existing issue."
        action={
          <Button size="sm" data-primary="" onClick={() => onCreate()}>
            <Icon icon={PlusSignIcon} size={16} />
            New issue
          </Button>
        }
      />
    )
  } else if (filters.visible.length === 0) {
    body = (
      <EmptyState
        className={styles.sectionState}
        icon={<Icon icon={Search01Icon} size={20} />}
        title="No issues match"
        description={filters.query.trim() ? `Nothing in this project matches “${filters.query.trim()}” with these filters.` : 'Try fewer filters.'}
        action={
          <Button size="sm" variant="secondary" onClick={filters.clearAll}>
            Clear search and filters
          </Button>
        }
      />
    )
  } else {
    body = <IssueList issues={filters.visible} heading="h3" onCreate={onCreate} />
  }

  return (
    <DetailSection id="project-issues" title="Issues" note={filters.narrowed ? `${filters.visible.length} of ${issues.length}` : issues.length}>
      <div className={styles.issues}>
        {issues.length > 0 && (
          <IssueToolbar issues={issues} state={filters} searchLabel="Search this project's issues" usedLabelsOnly className={styles.toolbar} />
        )}
        {body}
      </div>
    </DetailSection>
  )
}
