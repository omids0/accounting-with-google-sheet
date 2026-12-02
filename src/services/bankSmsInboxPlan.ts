import type { ReviewedSms } from './bankSmsQueue'

/** Unanswered SMS leave the inbox tab after this many days (the phone's queue keeps them). */
export const INBOX_KEEP_DAYS = 30

const DAY_MS = 86_400_000

/**
 * A row this phone wrote and cannot see yet is not read as «handled elsewhere» for this long:
 * the write may still be on its way through the outbox.
 */
export const INBOX_GRACE_MS = 5 * 60_000

export interface InboxRow {
  id: string
  rowNumber: number
  /** Epoch ms; NaN when the cell was edited into something else (never expires). */
  receivedAt: number
}

export interface InboxPlan {
  /** Queued SMS the tab does not have yet. */
  append: ReviewedSms[]
  /** Rows to delete: answered on this phone, or older than `INBOX_KEEP_DAYS`. */
  remove: InboxRow[]
  /** SMS whose row this phone wrote is gone: answered elsewhere; leave the queue. */
  handled: string[]
  /** The next `inboxUploaded`. */
  uploaded: Record<string, number>
}

/**
 * One pass of the phone ↔ «پیامک_ورودی» mirror. `reviewed` = queued SMS worth showing (no
 * irrelevant or hidden kind), `pendingIds` = every SMS still in the phone's queue. The phone only
 * deletes rows it wrote itself (another phone's rows are its own business), except expired ones.
 * `uploaded` is this book's list only. `settled` = no write of this book waits in the outbox; until
 * then a missing row may simply not have arrived, so no SMS is read as answered elsewhere.
 */
export function planInboxSync(
  rows: InboxRow[],
  reviewed: ReviewedSms[],
  pendingIds: ReadonlySet<string>,
  uploaded: Readonly<Record<string, number>>,
  now: number,
  settled = true
): InboxPlan {
  const cutoff = now - INBOX_KEEP_DAYS * DAY_MS
  const rowById = new Map(rows.map(row => [row.id, row]))
  const next = { ...uploaded }
  const remove: InboxRow[] = []
  const handled: string[] = []

  for (const row of rows) {
    const expired = row.receivedAt < cutoff

    if (expired || (row.id in uploaded && !pendingIds.has(row.id))) remove.push(row)
    // Only the row expires: the SMS stays in the phone's queue, whose own range decides.
    if (expired) delete next[row.id]
  }

  for (const [id, at] of Object.entries(uploaded)) {
    if (rowById.has(id) || !settled || now - at < INBOX_GRACE_MS) continue
    if (pendingIds.has(id)) handled.push(id)
    delete next[id]
  }

  const gone = new Set(handled)

  for (const id of gone) delete next[id]

  const append = reviewed.filter(
    ({ sms }) =>
      sms.receivedAt >= cutoff && !rowById.has(sms.id) && !(sms.id in next) && !gone.has(sms.id)
  )

  for (const { sms } of append) next[sms.id] = now

  return { append, remove, handled: [...gone], uploaded: next }
}
