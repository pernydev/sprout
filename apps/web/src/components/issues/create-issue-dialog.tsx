import { ArrowDown01Icon, Folder01Icon, Globe02Icon } from '@hugeicons/core-free-icons'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MentionMenu } from '@/components/markdown/mention-menu'
import { Avatar } from '@/components/ui/avatar/avatar'
import { Button } from '@/components/ui/button/button'
import { Dialog, DialogContent } from '@/components/ui/dialog/dialog'
import styles from '@/components/ui/form-dialog.module.css'
import { Input } from '@/components/ui/input/input'
import { Icon } from '@/components/ui/lib/icons'
import { MenuCreateField, MultiMenu, NONE } from '@/components/ui/option-menu'
import { Select } from '@/components/ui/select/select'
import selectStyles from '@/components/ui/select/select.module.css'
import { Textarea } from '@/components/ui/textarea/textarea'
import { type Project, messageOf } from '@/lib/api/client'
import { useViewer } from '@/lib/session'
import { newIssueId, useCreateIssue, useCreateLabel, useLabels, useMembers, useProjects, useStatuses, useSyncStatus, useTeams, useUpdateListedIssue } from '@/lib/sync'
import { showFailure } from '@/lib/toasts'
import type { Issue, IssuePriority, Named } from '@/lib/types'
import { PRIORITY_LABEL, PRIORITY_ORDER, PriorityGlyph } from './issue-meta'
import { statusOptions } from './issue-pickers'
import { type NewDraft, type RefusedIssue, changesTo, newIssues } from './new-issues'

/**
 * The "New issue" dialog. Opens the new issue at once, unless it is a sub-issue. If that is refused later,
 * `RefusedIssueDialog` brings back what was typed.
 */
export function CreateIssueDialog({
  open,
  onOpenChange,
  statusId,
  initialTeamId,
  project,
  parent,
  refused,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTeamId?: string
  /** Presets the status, for a group's "+" button. */
  statusId?: string
  /** Files the issue under this project, which is then shown rather than asked. */
  project?: Project
  /** Makes it a sub-issue of this one, starting in the same team and project. */
  parent?: Issue
  /** Starts with this one again, and says why it was refused. */
  refused?: RefusedIssue
}) {
  const purpose = parent
    ? `Part of ${parent.key}: ${parent.title}`
    : project
      ? `Filed under ${project.name}.`
      : 'Describe the work, then file it with a team.'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={parent ? 'New sub-issue' : 'New issue'}
        description={purpose}
        className={styles.dialog}
      >
        {/* Mounted only while open, so every opening starts from fresh state. */}
        {open && (
          <CreateIssueForm
            key={refused?.draft.id}
            initialTeamId={initialTeamId}
            initialStatusId={statusId}
            project={project}
            parent={parent}
            refused={refused}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function NewLabelField({ onCreated }: { onCreated: (label: Named) => void }) {
  const createLabel = useCreateLabel()
  return (
    <MenuCreateField
      placeholder="New label"
      pending={createLabel.isPending}
      error={createLabel.error}
      onCreate={(name) => createLabel.mutate(name, { onSuccess: onCreated })}
    />
  )
}

function CreateIssueForm({
  initialStatusId,
  initialTeamId,
  project,
  parent,
  refused,
  onDone,
}: {
  initialTeamId?: string
  initialStatusId?: string
  project?: Project
  parent?: Issue
  refused?: RefusedIssue
  onDone: () => void
}) {
  const createIssue = useCreateIssue()
  const updateIssue = useUpdateListedIssue({ isSilent: true })
  const navigate = useNavigate()
  const viewer = useViewer()
  const labelsId = useId()
  const allTeams = useTeams()
  const { state, retry } = useSyncStatus()
  const teams = (allTeams ?? []).filter((team) => team.joined || team.id === initialTeamId)
  const hasNoTeam = allTeams !== undefined && teams.length === 0
  const teamsFailed = !allTeams && state === 'failed'
  const members = useMembers() ?? []
  const projects = useProjects() ?? []
  const allLabels = useLabels() ?? []
  const statuses = useStatuses() ?? []

  const written = refused?.draft
  // Always the same, so that sending it again never makes a second one.
  const [id] = useState(() => written?.id ?? newIssueId())
  const router = useRouter()
  // The code of its page, which otherwise only starts loading once the dialog is gone.
  useEffect(() => void router.preloadRoute({ to: '/issues/$issueKey', params: { issueKey: id } }), [router, id])
  const [error, setError] = useState(refused?.error ?? null)
  const isSending = useRef(false)
  const [title, setTitle] = useState(written?.title ?? '')
  const [description, setDescription] = useState(written?.description ?? '')
  const descriptionField = useRef<HTMLTextAreaElement>(null)
  const [pickedTeam, setPickedTeam] = useState(written?.teamId)
  const [pickedStatusId, setPickedStatusId] = useState(written?.statusId ?? initialStatusId)
  const [priority, setPriority] = useState<IssuePriority>(written?.priority ?? 'none')
  const [assigneeId, setAssigneeId] = useState(written?.assignee?.id ?? NONE)
  const [projectId, setProjectId] = useState((written ? written.project : parent?.project)?.id ?? NONE)
  const [labelIds, setLabelIds] = useState(written?.labels?.map((label) => label.id) ?? [])

  const statusId = pickedStatusId ?? statuses.find((status) => status.category === 'todo')?.id
  // Unless one was picked: the page's team, else one of the project's own, else the first the user is in.
  const projectTeam = project && teams.find((team) => project.teams.some((own) => own.id === team.id))
  // Someone who is not in the parent's team files it with their own.
  const parentTeam = teams.find((team) => team.id === parent?.teamId)
  const teamId = pickedTeam ?? initialTeamId ?? parentTeam?.id ?? projectTeam?.id ?? teams[0]?.id
  const chosenProject = project ?? projects.find((candidate) => candidate.id === projectId)
  const labels = allLabels.filter((label) => labelIds.includes(label.id))
  const trimmed = title.trim()
  const canSubmit = trimmed !== '' && teamId !== undefined

  async function create(draft: NewDraft) {
    const issue = await createIssue.mutateAsync(draft)
    // The first attempt can have been saved without an answer. Then this one changed nothing.
    const patch = refused && changesTo(issue, draft)
    if (patch) {
      updateIssue
        .mutateAsync({ id, patch })
        .catch((refusal) => showFailure(`${issue.key} was created, but not with your last changes. ${messageOf(refusal, 'Try again.')}`))
    }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    if (!canSubmit || isSending.current) return
    isSending.current = true
    const assignee = members.find((member) => member.id === assigneeId)
    const draft: NewDraft = {
      id,
      teamId,
      title: trimmed,
      description,
      statusId,
      priority,
      assignee: assignee ? { id: assignee.id, name: assignee.name } : null,
      project: chosenProject ? { id: chosenProject.id, name: chosenProject.name } : null,
      labels,
      parent: parent && { id: parent.id, key: parent.key, title: parent.title, status: parent.status },
    }
    const refusal = await newIssues.send({ draft, project, viewer }, create)
    isSending.current = false
    if (refusal) {
      setError(refusal)
      return
    }
    onDone()
    if (!parent) void navigate({ to: '/issues/$issueKey', params: { issueKey: id } })
  }

  /** Ctrl or Cmd with Enter creates the issue from anywhere in the form. */
  function submitOnModEnter(event: KeyboardEvent) {
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return
    event.preventDefault()
    void submit()
  }

  const labelSummary = labels.length === 0 ? 'No labels' : labels.map((label) => label.name).join(', ')

  const labelsField = (
    <div className={selectStyles.field}>
      <label htmlFor={labelsId}>Labels</label>
      <MultiMenu
        label="Labels"
        options={allLabels.map((label) => ({ value: label.id, label: label.name }))}
        value={labelIds}
        onChange={setLabelIds}
        empty="No labels yet"
        footer={<NewLabelField onCreated={(label) => setLabelIds((current) => [...current, label.id])} />}
        trigger={
          <button type="button" id={labelsId} className={selectStyles.trigger}>
            <span className={styles.labelsValue} data-placeholder={labels.length === 0 || undefined}>
              {labelSummary}
            </span>
            <Icon icon={ArrowDown01Icon} size={16} className={selectStyles.chevron} />
          </button>
        }
      />
    </div>
  )

  return (
    <form className={styles.form} onSubmit={submit} onKeyDown={submitOnModEnter}>
      <Input
        label="Title"
        autoFocus
        required
        placeholder="Issue title"
        value={title}
        onChange={(event) => {
          setTitle(event.target.value)
          setError(null)
        }}
      />
      <Textarea
        ref={descriptionField}
        label="Description"
        placeholder="Add a description"
        rows={3}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <MentionMenu field={descriptionField} members={members} />
      <div className={styles.pair}>
        <Select
          label="Team"
          value={teamId ?? ''}
          placeholder={hasNoTeam ? 'No team yet' : teamsFailed ? 'Not loaded' : 'Loading teams'}
          disabled={hasNoTeam}
          onValueChange={setPickedTeam}
          options={teams.map((team) => ({ value: team.id, label: team.name }))}
        />
        <Select
          label="Status"
          value={statusId ?? ''}
          onValueChange={setPickedStatusId}
          options={statusOptions(statuses)}
        />
      </div>
      <div className={styles.pair}>
        <Select
          label="Priority"
          value={priority}
          onValueChange={(value) => setPriority(value as IssuePriority)}
          options={PRIORITY_ORDER.map((value) => ({
            value,
            label: PRIORITY_LABEL[value],
            icon: <PriorityGlyph priority={value} />,
          }))}
        />
        <Select
          label="Assignee"
          value={assigneeId}
          onValueChange={setAssigneeId}
          options={[
            { value: NONE, label: 'Unassigned' },
            ...members.map((member) => ({
              value: member.id,
              label: member.name,
              icon: <Avatar name={member.name} size="sm" className={styles.optionAvatar} />,
            })),
          ]}
        />
      </div>
      {project ? (
        labelsField
      ) : (
        <div className={styles.pair}>
          <Select
            label="Project"
            value={projectId}
            onValueChange={setProjectId}
            options={[
              { value: NONE, label: 'No project' },
              ...projects.map(({ id, name, publicSince }) => ({
                value: id,
                label: name,
                icon: <Icon icon={publicSince ? Globe02Icon : Folder01Icon} size={16} />,
              })),
            ]}
          />
          {labelsField}
        </div>
      )}
      {(hasNoTeam || teamsFailed) && (
        <p role={hasNoTeam ? 'status' : 'alert'} className={styles.note}>
          {hasNoTeam
            ? 'An issue belongs to a team, and you are not in one yet. Join or create one from the sidebar first.'
            : 'Your teams could not be loaded.'}{' '}
          {teamsFailed && (
            <button type="button" onClick={retry}>
              Try again
            </button>
          )}
        </p>
      )}
      {chosenProject?.publicSince && (
        <p className={styles.note}>{chosenProject.name} is public, so anyone on the internet will be able to read this issue.</p>
      )}
      <div className={styles.footer}>
        {error && (
          <p role="alert" className={styles.error}>
            The issue could not be created. {messageOf(error, 'Try again.')}
          </p>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" data-primary="" disabled={!canSubmit}>
          Create issue
        </Button>
      </div>
    </form>
  )
}
