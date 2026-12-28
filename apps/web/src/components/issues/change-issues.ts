import { useQueryClient } from '@tanstack/react-query'
import { ApiError, type IssuePatch } from '@/lib/api/client'
import { useIsPublic } from '@/hooks/use-is-public'
import { useSession, viewerIn } from '@/lib/session'
import { createStore } from '@/lib/store'
import { useUpdateListedIssue } from '@/lib/sync'
import { showNote } from '@/lib/toasts'
import type { Issue } from '@/lib/types'
import { newIssues } from './new-issues'

interface Change {
  issue: Issue
  patch: IssuePatch
}

interface Done {
  /** What was changed, e.g. "status of ENG-1". */
  what: string
  /** What would put it back. */
  changes: Change[]
  viewer: string
}

const MOST_REMEMBERED = 50
let done: Done[] = []

/** Changes that wait for someone to agree that issues become readable for everyone. */
export const publicMove = createStore<{
  what: string
  changes: Change[]
  /** The ones among them that make an issue public. */
  exposing: Change[]
  /** What they undo, if that is what they are for. */
  undoes?: Done
} | null>(null)

export const nameOfIssues = (issues: { key: string }[]) => (issues.length === 1 ? issues[0].key : `${issues.length} issues`)

/** The same fields as in a patch, as they are now. */
const currentValues = (issue: Issue, { confirmPublic: _confirmPublic, ...patch }: IssuePatch): IssuePatch =>
  Object.fromEntries((Object.keys(patch) as (keyof typeof patch)[]).map((field) => [field, issue[field]]))

/** Changes one or more issues at once, in a way that can be undone. Asks first if that would make any of them public. */
export function useChangeIssues() {
  const queryClient = useQueryClient()
  const update = useUpdateListedIssue()
  const isPublic = useIsPublic()
  const me = useSession()?.user

  /** Lets changes be undone. Answers with a way to forget one of them, for when it could not be saved. */
  function remember(changes: Change[], what: string) {
    const entry: Done = {
      what,
      viewer: viewerIn(queryClient),
      changes: changes.map(({ issue, patch }) => ({ issue: { ...issue, ...patch }, patch: currentValues(issue, patch) })),
    }
    done = [...done, entry].slice(-MOST_REMEMBERED)
    return (id: string) => {
      entry.changes = entry.changes.filter(({ issue }) => issue.id !== id)
      if (entry.changes.length === 0) done = done.filter((one) => one !== entry)
    }
  }

  async function send(changes: Change[], what: string, undoes?: Done) {
    const forget = undoes ? undefined : remember(changes, what)
    done = done.filter((one) => one !== undoes)
    const failed = new Set<string>()
    const hopeless = new Set<string>()
    const refused: Change[] = []
    await Promise.all(
      changes.map((change) => {
        const { issue: { id }, patch } = change
        newIssues.amend(id, patch)
        return update.mutateAsync({ id, patch }).catch((error: unknown) => {
          failed.add(id)
          forget?.(id)
          // The project became public after this page last heard of it.
          if (error instanceof ApiError && error.code === 'confirm_public') refused.push(change)
          // The issue may be gone by now, for example. Trying again would only stand in the way of what came before.
          else if (error instanceof ApiError && error.status >= 400 && error.status < 500) hopeless.add(id)
        })
      }),
    )
    // What could not be undone for now still can be.
    const left = undoes?.changes.filter(({ issue }) => failed.has(issue.id) && !hopeless.has(issue.id)) ?? []
    const rest = undoes && left.length > 0 ? { ...undoes, changes: left } : undefined
    if (rest) done = [...done, rest]
    else if (undoes && failed.size < changes.length) showNote(`Undid the change to the ${what}.`)
    if (refused.length > 0) publicMove.set({ what, changes: refused, exposing: refused, undoes: rest })
  }

  function sendOrAsk(changes: Change[], what: string, undoes?: Done) {
    const exposing = changes.filter(
      ({ issue, patch }) => isPublic(patch.project) && patch.project?.id !== issue.project?.id,
    )
    if (exposing.length > 0) publicMove.set({ what, changes, exposing, undoes })
    else void send(changes, what, undoes)
  }

  return {
    change: (changes: Change[], what: string) => sendOrAsk(changes, what),
    /** Or to nobody, if they are all mine. */
    assignToMe(issues: Issue[]) {
      if (!me) return
      const assignee = issues.every((issue) => issue.assignee?.id === me.id) ? null : { id: me.id, name: me.name }
      sendOrAsk(issues.map((issue) => ({ issue, patch: { assignee } })), `assignee of ${nameOfIssues(issues)}`)
    },
    /** One change that cannot make anything public. Its promise is broken if it could not be saved. */
    async save(change: Change, what: string) {
      const forget = remember([change], what)
      newIssues.amend(change.issue.id, change.patch)
      try {
        await update.mutateAsync({ id: change.issue.id, patch: change.patch })
      } catch (error) {
        forget(change.issue.id)
        throw error
      }
    },
    /** For changes that are saved elsewhere. */
    remember,
    confirmPublicMove() {
      const waiting = publicMove.get()
      publicMove.set(null)
      if (!waiting) return
      const { changes, exposing, what, undoes } = waiting
      void send(
        changes.map((one) => (exposing.includes(one) ? { ...one, patch: { ...one.patch, confirmPublic: true } } : one)),
        what,
        undoes,
      )
    },
    /** For what cannot be undone: undo then says so, rather than taking back what came before it. */
    rememberFinal(what: string) {
      done = [...done, { what, changes: [], viewer: viewerIn(queryClient) }]
    },
    /** Puts back what was changed last. False if there is nothing left to undo. */
    undo() {
      const last = done.at(-1)
      if (!last || last.viewer !== viewerIn(queryClient)) return false
      if (last.changes.length === 0) {
        done = done.slice(0, -1)
        return showNote(last.what)
      }
      sendOrAsk(last.changes, last.what, last)
    },
  }
}
