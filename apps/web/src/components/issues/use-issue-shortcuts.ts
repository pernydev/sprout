import { commands, type Anchor } from '@/components/commands/commands'
import { copyText } from '@/lib/copy-text'
import { useShortcut } from '@/lib/shortcuts'
import { showNote } from '@/lib/toasts'
import type { Issue } from '@/lib/types'
import { nameOfIssues, useChangeIssues } from './change-issues'
import type { IssueField } from './issue-fields'

async function copy(text: string, what: string) {
  if (await copyText(text)) showNote(`Copied ${what}.`)
}
export const copyIssueKeys = (issues: Issue[]) => copy(issues.map(({ key }) => key).join('\n'), nameOfIssues(issues))
export const copyIssueLinks = (issues: Issue[]) =>
  copy(issues.map(({ key }) => `${window.location.origin}/issues/${key}`).join('\n'), `the link to ${nameOfIssues(issues)}`)

/**
 * The keys that change issues. `targets` are those they are for at that moment, and `anchorOf` is where on the page
 * to show what a field can be set to.
 */
export function useIssueShortcuts(targets: () => Issue[], anchorOf: (field: IssueField) => Anchor | null | undefined) {
  const { assignToMe } = useChangeIssues()

  const forTargets = (run: (issues: Issue[]) => void) => () => {
    const issues = targets()
    if (issues.length === 0) return false
    run(issues)
  }
  const pick = (field: IssueField) =>
    forTargets((issues) => commands.set({ issues, field, anchor: anchorOf(field) ?? undefined, byKeyboard: true }))

  useShortcut('status', pick('status'))
  useShortcut('priority', pick('priority'))
  useShortcut('assignee', pick('assignee'))
  useShortcut('labels', pick('labels'))
  useShortcut('project', pick('project'))
  useShortcut('deadline', pick('deadline'))
  useShortcut('assignToMe', forTargets(assignToMe))
  useShortcut('copyKey', forTargets(copyIssueKeys))
  useShortcut('copyLink', forTargets(copyIssueLinks))
  useShortcut('commands', forTargets((issues) => commands.set({ issues })))
}
