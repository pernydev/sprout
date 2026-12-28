import { Delete02Icon, Search01Icon } from '@hugeicons/core-free-icons'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { EditableMarkdown } from '@/components/markdown/editable-markdown'
import {
  BackLink,
  CrumbSeparator,
  CurrentCrumb,
  DetailHeader,
  DetailLayout,
  DetailLoading,
  DetailPage,
  DetailSection,
  HeaderMenuButton,
  Placeholder,
  detailState,
  detailTitle,
} from '@/components/page/detail-page'
import { PublicBadge } from '@/components/projects/public-badge'
import { TeamIcon } from '@/components/teams/team-icon'
import { ActionItem, ActionMenu } from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EditableText } from '@/components/ui/editable-text'
import { EmptyState } from '@/components/ui/empty-state/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Icon } from '@/components/ui/lib/icons'
import { ApiError, type IssuePatch } from '@/lib/api/client'
import { useAddComment, useDeleteIssue, useIssueDetail, useMembers, useProjects, useStatuses, useTeams, useUpdateIssue } from '@/lib/sync'
import type { Named } from '@/lib/types'
import { CommentComposer } from './comment-composer'
import { IssueActivity } from './issue-activity'
import styles from './issue-page.module.css'
import { IssueProperties } from './issue-properties'
import { MoveToPublicDialog } from './move-to-public-dialog'
import { newIssues, useIsBeingCreated } from './new-issues'
import { type Opened, type ShownIssue, isIssueId, showIssue } from './opened-issue'
import { SubIssues } from './sub-issues'

/** Tells of a project whether anyone on the internet can read it. */
function useIsPublic() {
  const projects = useProjects() ?? []
  return (project: Named | null | undefined) => projects.some(({ id, publicSince }) => id === project?.id && publicSince !== null)
}

/** Stands in for the text of an issue whose properties are there already. */
function LoadingText({ label, widths }: { label: string; widths: string[] }) {
  return (
    <div className={styles.loadingText} aria-busy="true" aria-label={label}>
      {widths.map((width) => (
        <Placeholder key={width} width={width} />
      ))}
    </div>
  )
}

function LoadedIssue({
  shown: { issue, isRead, isNew },
  error,
  onRetry,
}: {
  shown: ShownIssue
  /** Why its description and timeline are not there. */
  error: Error | null
  onRetry: () => void
}) {
  const updateIssue = useUpdateIssue(issue.id)
  const addComment = useAddComment(issue.id)
  const members = useMembers()
  const statuses = useStatuses()
  const isPublicProject = useIsPublic()
  const isPublic = isPublicProject(issue.project)
  const [movingTo, setMovingTo] = useState<Named | null>(null)

  function save(patch: IssuePatch) {
    newIssues.amend(issue.id, patch)
    return updateIssue.mutateAsync(patch)
  }

  function change(patch: IssuePatch) {
    if (isPublicProject(patch.project) && !patch.confirmPublic) return setMovingTo(patch.project ?? null)
    save(patch).catch((refusal) => {
      // The project has only just become public.
      if (patch.project && refusal instanceof ApiError && refusal.code === 'confirm_public') setMovingTo(patch.project)
    })
  }
  const comments = issue.activity.filter((event) => event.body).length

  return (
    <DetailLayout
      label="Issue"
      head={
        <>
          <EditableText value={issue.title} onCommit={(title) => save({ title })} label="Title" required className={detailTitle} />
          {isRead ? (
            <EditableMarkdown value={issue.description} onSave={(description) => save({ description })} maxLength={20_000} members={members} />
          ) : (
            !error && <LoadingText label="Loading description" widths={['92%', '78%']} />
          )}
          {/* There is only one level. */}
          {!issue.parent && <SubIssues issue={issue} />}
        </>
      }
      side={<IssueProperties issue={issue} isNew={isNew} listClassName={styles.properties} onChange={change} />}
    >
      <DetailSection id="issue-activity" title="Activity" note={comments > 0 && `${comments} ${comments === 1 ? 'comment' : 'comments'}`}>
        {isRead ? (
          <IssueActivity
            statuses={statuses}
            events={issue.activity}
            isPublic={isPublic}
            members={members}
            onReply={(parentId, body, files) => addComment.mutateAsync({ body, files, parentId })}
          />
        ) : error ? (
          <ErrorState title="Description and activity could not be loaded" onRetry={onRetry} />
        ) : (
          <LoadingText label="Loading activity" widths={['46%']} />
        )}
        <div className={styles.newComment}>
          <CommentComposer about={issue.id} isPublic={isPublic} members={members} onSubmit={(body, files) => addComment.mutateAsync({ body, files })} />
        </div>
      </DetailSection>
      <MoveToPublicDialog
        issueKey={issue.key}
        project={movingTo}
        onCancel={() => setMovingTo(null)}
        onConfirm={(project) => {
          setMovingTo(null)
          change({ project, confirmPublic: true })
        }}
      />
    </DetailLayout>
  )
}

/** An issue's page: title, description and activity beside its properties. Draw another one for each issue. */
export function IssuePage({ address, id = address }: Pick<Opened, 'address' | 'id'>) {
  const navigate = useNavigate()
  const deleteIssue = useDeleteIssue(id)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // While this is under way the issue is already gone from the copy.
  const [deleting, setDeleting] = useState(false)
  const detail = useIssueDetail(id)
  const isNew = useIsBeingCreated(id)
  const [before, setBefore] = useState<ShownIssue | null>(null)
  const shown = showIssue(before, detail, { isNew, isDeleting: deleting })
  if (shown !== before) setBefore(shown)
  const current = shown?.issue
  const missing = !shown && detail.issue === null
  const name = current?.key ?? (isIssueId(address) ? '' : address)
  const team = useTeams()?.find((candidate) => candidate.id === current?.teamId)
  const isPublicProject = useIsPublic()

  function confirmDelete() {
    setDeleting(true)
    deleteIssue.mutate(undefined, {
      onSuccess: () => {
        setConfirmingDelete(false)
        void navigate({ to: '/issues' })
      },
      onError: () => setDeleting(false),
    })
  }

  let body
  if (shown) {
    body = <LoadedIssue shown={shown} error={detail.error} onRetry={detail.retry} />
  } else if (detail.issue === undefined && !detail.error) {
    body = <DetailLoading label="Loading issue" />
  } else {
    body = missing ? (
      <EmptyState
        className={detailState}
        icon={<Icon icon={Search01Icon} size={20} />}
        title="Issue not found"
        description={`There is no issue ${name ? `called ${name}` : 'at this address'}. It may have been deleted, or the link may be wrong.`}
        action={
          <Button size="sm" variant="secondary" onClick={() => void navigate({ to: '/issues' })}>
            Back to issues
          </Button>
        }
      />
    ) : (
      <ErrorState className={detailState} title="This issue could not be loaded" onRetry={detail.retry} />
    )
  }

  return (
    <DetailPage title={missing ? 'Issue not found' : current ? `${name} ${current.title}` : name}>
      <DetailHeader
        crumbs={
          <>
            <BackLink to="/issues">Issues</BackLink>
            <CrumbSeparator />
            {team && (
              <>
                <span className={styles.crumbTeam}>
                  <TeamIcon team={team} />
                  <span className={styles.crumbTeamName}>{team.name}</span>
                </span>
                <CrumbSeparator className={styles.crumbTeamSeparator} />
              </>
            )}
            <CurrentCrumb>{name}</CurrentCrumb>
          </>
        }
      >
        {isPublicProject(current?.project) && <PublicBadge />}
        {current && !deleting && (
          <ActionMenu label="Issue actions" trigger={<HeaderMenuButton label="Issue actions" />}>
            <ActionItem icon={<Icon icon={Delete02Icon} size={16} />} onSelect={() => setConfirmingDelete(true)} danger>
              Delete issue
            </ActionItem>
          </ActionMenu>
        )}
      </DetailHeader>

      {body}

      <ConfirmDialog
        open={confirmingDelete}
        onClose={() => {
          setConfirmingDelete(false)
          deleteIssue.reset()
        }}
        title={`Delete ${name}?`}
        description={`This permanently deletes the issue with its comments and activity. It cannot be undone.${
          current?.subIssueCount ? ' Its sub-issues are kept, without a parent.' : ''
        }`}
        error={deleteIssue.isError && 'The issue could not be deleted. Try again.'}
        confirmLabel="Delete issue"
        isPending={deleteIssue.isPending}
        onConfirm={confirmDelete}
      />
    </DetailPage>
  )
}
