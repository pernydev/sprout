import { Delete02Icon, Search01Icon } from '@hugeicons/core-free-icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useRef, useState } from 'react'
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
  detailState,
  detailTitle,
} from '@/components/page/detail-page'
import { TeamMark } from '@/components/teams/team-mark'
import { ActionItem, ActionMenu } from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EditableText } from '@/components/ui/editable-text'
import { EmptyState } from '@/components/ui/empty-state/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Icon } from '@/components/ui/lib/icons'
import { NotFoundError, type IssuePatch } from '@/lib/api/client'
import { issueQuery, teamsQuery, useAddComment, useDeleteIssue, useUpdateIssue } from '@/lib/api/queries'
import type { Issue } from '@/lib/types'
import { CommentComposer } from './comment-composer'
import { IssueActivity } from './issue-activity'
import styles from './issue-page.module.css'
import { IssueProperties } from './issue-properties'

function LoadedIssue({ issue }: { issue: Issue }) {
  const updateIssue = useUpdateIssue(issue.key)
  const addComment = useAddComment(issue.key)
  const change = (patch: IssuePatch) => updateIssue.mutate(patch)
  const comments = issue.activity.filter((event) => event.body).length

  return (
    <DetailLayout
      label="Issue"
      head={
        <>
          <EditableText value={issue.title} onCommit={(title) => change({ title })} label="Title" required className={detailTitle} />
          <EditableMarkdown value={issue.description} onSave={(description) => updateIssue.mutateAsync({ description })} maxLength={20_000} />
        </>
      }
      side={<IssueProperties issue={issue} listClassName={styles.properties} onChange={change} />}
    >
      <DetailSection id="issue-activity" title="Activity" note={comments > 0 && `${comments} ${comments === 1 ? 'comment' : 'comments'}`}>
        <IssueActivity events={issue.activity} onReply={(parentId, body, attachments) => addComment.mutateAsync({ body, attachments, parentId })} />
        <div className={styles.newComment}>
          <CommentComposer onSubmit={(body, attachments) => addComment.mutateAsync({ body, attachments })} />
        </div>
      </DetailSection>
    </DetailLayout>
  )
}

/** An issue's page: title, description and activity beside its properties. */
export function IssuePage({ issueKey }: { issueKey: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const deleteIssue = useDeleteIssue(issueKey)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // While a delete is in flight (and once it has succeeded) this page must not fetch the issue again: the delete
  // removes the cached issue, and a mounted query would refetch it straight away and get a 404.
  const [deleting, setDeleting] = useState(false)
  const issue = useQuery({ ...issueQuery(issueKey), enabled: !deleting })
  const missing = issue.error instanceof NotFoundError
  // The page keeps showing the issue it had until it navigates away.
  const shown = useRef<Issue | undefined>(undefined)
  if (issue.data) shown.current = issue.data
  const teamId = (issue.data ?? (deleting ? shown.current : undefined))?.teamId
  const team = useQuery(teamsQuery).data?.find((candidate) => candidate.id === teamId)

  function confirmDelete() {
    setDeleting(true)
    // Stop any fetch of this issue that is already running, so it cannot land after the delete.
    void queryClient.cancelQueries({ queryKey: issueQuery(issueKey).queryKey })
    deleteIssue.mutate(undefined, {
      onSuccess: () => {
        setConfirmingDelete(false)
        void navigate({ to: '/issues' })
      },
      onError: () => setDeleting(false),
    })
  }

  let body
  if (deleting && shown.current) {
    body = <LoadedIssue key={shown.current.key} issue={shown.current} />
  } else if (issue.isPending) {
    body = <DetailLoading label="Loading issue" />
  } else if (issue.data && !missing) {
    // Keyed so a half-typed edit never carries over to another issue.
    body = <LoadedIssue key={issue.data.key} issue={issue.data} />
  } else {
    body = missing ? (
      <EmptyState
        className={detailState}
        icon={<Icon icon={Search01Icon} size={20} />}
        title="Issue not found"
        description={`There is no issue called ${issueKey}. It may have been deleted, or the link may be wrong.`}
        action={
          <Button size="sm" variant="secondary" onClick={() => void navigate({ to: '/issues' })}>
            Back to issues
          </Button>
        }
      />
    ) : (
      <ErrorState className={detailState} title="This issue could not be loaded" onRetry={() => void issue.refetch()} />
    )
  }

  return (
    <DetailPage title={missing ? 'Issue not found' : issue.data ? `${issueKey} ${issue.data.title}` : issueKey}>
      <DetailHeader
        crumbs={
          <>
            <BackLink to="/issues">Issues</BackLink>
            <CrumbSeparator />
            {team && (
              <>
                <span className={styles.crumbTeam}>
                  <TeamMark team={team} />
                  <span className={styles.crumbTeamName}>{team.name}</span>
                </span>
                <CrumbSeparator className={styles.crumbTeamSeparator} />
              </>
            )}
            <CurrentCrumb>{issueKey}</CurrentCrumb>
          </>
        }
      >
        {issue.data && !missing && !deleting && (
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
        title={`Delete ${issueKey}?`}
        description="This permanently deletes the issue with its comments and activity. It cannot be undone."
        error={deleteIssue.isError && 'The issue could not be deleted. Try again.'}
        confirmLabel="Delete issue"
        isPending={deleteIssue.isPending}
        onConfirm={confirmDelete}
      />
    </DetailPage>
  )
}
