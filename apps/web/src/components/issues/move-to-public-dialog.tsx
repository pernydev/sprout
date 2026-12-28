import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import type { Named } from '@/lib/types'

/** Asks before an issue that only the workspace could read becomes readable for everyone. */
export function MoveToPublicDialog({
  issueKey,
  project,
  onCancel,
  onConfirm,
}: {
  issueKey: string
  /** The public project it would move to. Null while nothing is asked. */
  project: Named | null
  onCancel: () => void
  onConfirm: (project: Named) => void
}) {
  return (
    <ConfirmDialog
      isPrimary
      open={project !== null}
      onClose={onCancel}
      title={`Make ${issueKey} public?`}
      description={`${project?.name} is public. Anyone on the internet will be able to read this issue, with all of its comments and history.`}
      confirmLabel="Move and make public"
      onConfirm={() => project && onConfirm(project)}
    />
  )
}
