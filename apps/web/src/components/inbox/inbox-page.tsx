import {
  Cancel01Icon,
  Delete02Icon,
  InboxCheckIcon,
  InboxIcon,
  MailOpen01Icon,
  MoreHorizontalIcon,
  PlusSignIcon,
  Search01Icon,
} from '@hugeicons/core-free-icons'
import { useNavigate } from '@tanstack/react-router'
import { Suspense, lazy, useMemo, useState, type CSSProperties, type ReactNode } from 'react'

import { CreateIssueDialog } from '@/components/issues/create-issue-dialog'
import { ListPage } from '@/components/page/list-page'
import { ActionItem, ActionMenu, ActionSeparator } from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState } from '@/components/ui/empty-state/empty-state'
import { ErrorState, InlineError } from '@/components/ui/error-state'
import { FilterButton } from '@/components/ui/filter-button'
import { Icon } from '@/components/ui/lib/icons'
import { MultiMenu } from '@/components/ui/option-menu'
import SegmentedControl from '@/components/ui/segmented-control/segmented-control'
import { Tooltip } from '@/components/ui/tooltip/tooltip'
import { useResizableWidth } from '@/hooks/use-resizable-width'
import {
  useDeleteNotification,
  useDeleteNotifications,
  useMarkAllNotificationsRead,
  useNotifications,
  useSetNotificationRead,
  useSyncStatus,
} from '@/lib/sync'
import styles from './inbox-page.module.css'
import { NotificationList, NotificationListLoading } from './notification-list'
import { NOTIFICATION_TYPES, toItem, type InboxItem } from './notifications'
import { RunPreview } from './run-preview'

// These bring what is needed to show Markdown, which is a third of this page and not needed for the list.
const IssuePreview = lazy(() => import('./issue-preview').then((module) => ({ default: module.IssuePreview })))
const PullPreview = lazy(() => import('./pull-preview').then((module) => ({ default: module.PullPreview })))

type Show = 'all' | 'unread'

/** Phones open an issue straight away; wider screens preview it first. */
const PHONE_QUERY = '(max-width: 767px)'
const isPhone = () => typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches

/** More rows than this would slow the page down. */
const LISTED = 200

/** The inbox: notifications on the left, the selected one previewed on the right. */
export function InboxPage() {
  const navigate = useNavigate()
  const sync = useSyncStatus()
  const notifications = useNotifications()
  const setRead = useSetNotificationRead()
  // Not worth a word if it fails: nobody asked for it.
  const markRead = useSetNotificationRead({ isSilent: true })
  const markAllIssuesRead = useMarkAllNotificationsRead()
  const deleteNotification = useDeleteNotification()
  const deleteNotifications = useDeleteNotifications()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [show, setShow] = useState<Show>('all')
  /** Types to keep; empty means every type. */
  const [types, setTypes] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [confirmingDeleteAll, setConfirmingDeleteAll] = useState(false)

  const listPanel = useResizableWidth({
    storageKey: 'sprout.inbox.width',
    defaultWidth: 480,
    min: 340,
    max: 720,
  })

  const items = useMemo(() => (notifications ?? []).map(toItem), [notifications])
  const selected = notifications?.find((item) => item.id === selectedId)

  function setUnread(id: string, unread: boolean) {
    setRead.mutate({ id, read: !unread })
  }

  function markOpened(item: InboxItem) {
    if (item.unread) markRead.mutate({ id: item.id, read: true })
  }

  function remove(id: string) {
    deleteNotification.mutate(id)
    if (id === selectedId) setSelectedId(null)
  }

  function openIssue(item: InboxItem) {
    markOpened(item)
    if (item.runId) return void navigate({ to: '/runs/$runId', params: { runId: item.runId } })
    if (item.pull) return void navigate({ to: '/pull-requests/$pullRequestId', params: { pullRequestId: item.pull.id } })
    void navigate({
      to: '/issues/$issueKey',
      params: { issueKey: item.ref },
    })
  }

  function open(item: InboxItem) {
    // Phones have no room for a preview: an issue opens on its own page.
    if (isPhone()) return openIssue(item)
    setSelectedId(item.id)
    markOpened(item)
  }

  function markAllRead() {
    markAllIssuesRead.mutate()
  }

  function deleteAllRead() {
    deleteNotifications.mutate('read')
    // Opening a notification marks it read, so the open one is always among those removed.
    setSelectedId(null)
  }

  function deleteAll() {
    deleteNotifications.mutate('all')
    setSelectedId(null)
    setConfirmingDeleteAll(false)
  }

  const typeFilter = types.length > 0
  const visible = items.filter(
    (item) =>
      (!typeFilter || types.includes(item.type)) &&
      // Keep the open notification in the list even though opening it marked it read.
      (show === 'all' || item.unread || item.id === selectedId),
  )
  const unreadCount = items.filter((item) => item.unread).length
  const hasRead = items.some((item) => !item.unread)
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const item of items) counts[item.type] = (counts[item.type] ?? 0) + 1
    return counts
  }, [items])

  /** Counts and bulk actions only mean something once there is a list. */
  const ready = notifications !== undefined
  const failed = !ready && sync.state === 'failed'
  const loading = !ready && !failed

  let list: ReactNode
  if (loading) {
    list = <NotificationListLoading />
  } else if (failed) {
    list = <ErrorState className={styles.state} title="Notifications could not be loaded" onRetry={sync.retry} />
  } else if (items.length === 0) {
    list = (
      <EmptyState
        className={styles.state}
        icon={<Icon icon={InboxCheckIcon} size={20} />}
        title="You're all caught up"
        description="Assignments, mentions, comments and changes on your issues and pull requests show up here."
      />
    )
  } else if (visible.length === 0) {
    const onlyUnread = show === 'unread' && !typeFilter
    list = (
      <EmptyState
        className={styles.state}
        icon={<Icon icon={onlyUnread ? InboxCheckIcon : Search01Icon} size={20} />}
        title={onlyUnread ? 'No unread notifications' : 'No notifications match'}
        description={
          onlyUnread
            ? 'Everything here has been read.'
            : show === 'unread'
              ? 'Nothing unread of these types.'
              : 'Nothing of these types.'
        }
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setShow('all')
              setTypes([])
            }}
          >
            {onlyUnread ? 'Show all' : 'Clear filters'}
          </Button>
        }
      />
    )
  } else {
    list = (
      <>
        <NotificationList
          items={visible.slice(0, LISTED)}
          selectedId={selectedId}
          onOpen={open}
          onOpenIssue={openIssue}
          onSetUnread={setUnread}
          onDelete={remove}
        />
        {visible.length > LISTED && <p className={styles.more}>Only the {LISTED} newest are listed. Narrow the filters to see others.</p>}
      </>
    )
  }

  let preview: ReactNode
  if (selected?.type === 'agent') {
    preview = (
      <RunPreview
        key={selected.id}
        notification={selected}
        onBack={() => setSelectedId(null)}
        onMarkUnread={() => setUnread(selected.id, true)}
        onDelete={() => remove(selected.id)}
      />
    )
  } else if (selected) {
    const actions = {
      onBack: () => setSelectedId(null),
      onMarkUnread: () => setUnread(selected.id, true),
      onDelete: () => remove(selected.id),
    }
    preview = (
      <Suspense
        fallback={
          <div className={styles.previewEmpty} aria-busy="true">
            <p className={styles.previewEmptyText}>Loading…</p>
          </div>
        }
      >
        {selected.type === 'pull_request' ? (
          <PullPreview key={selected.id} notification={selected} {...actions} />
        ) : (
          <IssuePreview key={selected.id} notification={selected} {...actions} />
        )}
      </Suspense>
    )
  } else {
    preview = (
      <div className={styles.previewEmpty}>
        <span className={styles.previewEmptyIcon} aria-hidden="true">
          <Icon icon={InboxIcon} size={20} />
        </span>
        <p className={styles.previewEmptyTitle}>
          {loading
            ? 'Loading your inbox'
            : failed
              ? 'Inbox unavailable'
              : items.length === 0
                ? 'Nothing to read'
                : 'Select a notification'}
        </p>
        {ready && items.length > 0 && (
          <p className={styles.previewEmptyText}>What changed, and what it is about, appear here.</p>
        )}
      </div>
    )
  }

  return (
    <ListPage
      title="Inbox"
      count={ready ? (unreadCount > 0 ? `${unreadCount} unread` : 'All read') : undefined}
      className={styles.page}
      data-selected={selected ? '' : undefined}
      actions={
        <>
          <Button
            size="sm"
            variant="secondary"
            className={styles.markAll}
            aria-label="Mark all read"
            disabled={!ready || unreadCount === 0}
            onClick={markAllRead}
          >
            <Icon icon={MailOpen01Icon} size={16} />
            <span className={styles.markAllText}>Mark all read</span>
          </Button>
          <ActionMenu
            label="Inbox actions"
            trigger={
              <button type="button" className={styles.headerIcon} aria-label="Inbox actions">
                <Icon icon={MoreHorizontalIcon} size={18} />
              </button>
            }
          >
            <ActionItem
              icon={<Icon icon={MailOpen01Icon} size={16} />}
              onSelect={markAllRead}
              disabled={!ready || unreadCount === 0}
            >
              Mark all as read
            </ActionItem>
            <ActionSeparator />
            <ActionItem
              icon={<Icon icon={Delete02Icon} size={16} />}
              onSelect={deleteAllRead}
              disabled={!ready || !hasRead}
            >
              Delete all read
            </ActionItem>
            <ActionItem
              icon={<Icon icon={Delete02Icon} size={16} />}
              onSelect={() => setConfirmingDeleteAll(true)}
              disabled={!ready || items.length === 0}
              danger
            >
              Delete all
            </ActionItem>
          </ActionMenu>
          <Tooltip content="New issue">
            <button
              type="button"
              className={styles.headerIcon}
              aria-label="New issue"
              onClick={() => setCreating(true)}
            >
              <Icon icon={PlusSignIcon} size={18} />
            </button>
          </Tooltip>
        </>
      }
    >
      <div className={styles.toolbar}>
        <SegmentedControl
          label="Show"
          className={styles.segments}
          value={show}
          onValueChange={(value) => setShow(value as Show)}
          options={[
            {
              value: 'all',
              label: 'All',
              accessory: ready ? <span className={styles.segmentCount}>{items.length}</span> : undefined,
            },
            {
              value: 'unread',
              label: 'Unread',
              accessory: ready ? <span className={styles.segmentCount}>{unreadCount}</span> : undefined,
            },
          ]}
        />
        <div className={styles.filters}>
          <MultiMenu
            label="Type"
            options={NOTIFICATION_TYPES.map((type) => ({
              value: type.value,
              label: type.label,
              count: ready ? (typeCounts[type.value] ?? 0) : undefined,
            }))}
            value={types}
            onChange={setTypes}
            trigger={<FilterButton label="Type" active={types.length} />}
          />
          {typeFilter && (
            <button
              type="button"
              className={styles.clearFilters}
              aria-label="Clear filters"
              onClick={() => setTypes([])}
            >
              <span className={styles.clearText}>Clear</span>
              <Icon icon={Cancel01Icon} size={16} className={styles.clearIcon} />
            </button>
          )}
        </div>
      </div>

      {ready && sync.error && (
        <InlineError className={styles.alert} onRetry={sync.retry}>
          Your inbox could not be refreshed.
        </InlineError>
      )}

      <div className={styles.split} style={{ '--list-width': `${listPanel.width}px` } as CSSProperties}>
        <section className={styles.listColumn} aria-label="Notifications">
          <div key={show} className={styles.listFrame}>{list}</div>
          <div
            {...listPanel.handleProps}
            aria-label="Resize notification list"
            className={styles.resize}
            data-dragging={listPanel.dragging || undefined}
          />
        </section>
        <section className={styles.previewFrame} aria-label="Notification preview">
          {preview}
        </section>
      </div>

      <CreateIssueDialog open={creating} onOpenChange={setCreating} />

      <ConfirmDialog
        open={confirmingDeleteAll}
        onClose={() => setConfirmingDeleteAll(false)}
        title="Delete all notifications?"
        description="This removes every notification in your inbox, read or not. What they are about is not changed."
        confirmLabel="Delete all"
        onConfirm={deleteAll}
      />
    </ListPage>
  )
}
