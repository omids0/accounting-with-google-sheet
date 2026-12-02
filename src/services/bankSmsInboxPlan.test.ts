import { describe, expect, it } from 'vitest'

import { INBOX_GRACE_MS, INBOX_KEEP_DAYS, planInboxSync, type InboxRow } from './bankSmsInboxPlan'
import type { ReviewedSms } from './bankSmsQueue'

const NOW = new Date(2026, 11, 2, 9, 0).getTime()
const DAY = 86_400_000
const LONG_AGO = NOW - 10 * 60_000

function sms(id: string, receivedAt = NOW - 60_000): ReviewedSms {
  return {
    sms: { id, sender: '+98700', body: `body ${id}`, receivedAt, source: 'live' },
    result: { kind: 'unknown' },
    amount: null,
    balance: null
  }
}

const row = (id: string, rowNumber: number, receivedAt = NOW - 60_000): InboxRow => ({
  id,
  rowNumber,
  receivedAt
})

describe('planInboxSync', () => {
  it('sends queued SMS the tab does not have, once', () => {
    const plan = planInboxSync([row('a', 2)], [sms('a'), sms('b')], new Set(['a', 'b']), {}, NOW)

    expect(plan.append.map(entry => entry.sms.id)).toEqual(['b'])
    expect(plan.uploaded).toEqual({ b: NOW })
    expect(plan.remove).toEqual([])
    expect(plan.handled).toEqual([])
  })

  it('deletes the row of an SMS answered on this phone', () => {
    const plan = planInboxSync([row('a', 2)], [], new Set(), { a: LONG_AGO }, NOW)

    expect(plan.remove).toEqual([row('a', 2)])
    expect(plan.handled).toEqual([])
  })

  it('leaves the queue for an SMS whose row was deleted elsewhere, and does not send it again', () => {
    const plan = planInboxSync([], [sms('a')], new Set(['a']), { a: LONG_AGO }, NOW)

    expect(plan.handled).toEqual(['a'])
    expect(plan.append).toEqual([])
    expect(plan.uploaded).toEqual({})
  })

  it('waits while its own fresh write may still be on the way', () => {
    const plan = planInboxSync([], [sms('a')], new Set(['a']), { a: NOW - 1000 }, NOW)

    expect(plan.handled).toEqual([])
    expect(plan.append).toEqual([])
    expect(NOW - (NOW - 1000)).toBeLessThan(INBOX_GRACE_MS)
  })

  it('never touches a row another phone wrote while it is fresh', () => {
    const plan = planInboxSync([row('x', 2)], [], new Set(), {}, NOW)

    expect(plan.remove).toEqual([])
  })

  it('does not read a missing row as answered while a write waits in the outbox', () => {
    const plan = planInboxSync([], [sms('a')], new Set(['a']), { a: LONG_AGO }, NOW, false)

    expect(plan.handled).toEqual([])
    expect(plan.uploaded).toEqual({ a: LONG_AGO })
  })

  it('drops rows older than the keep window but leaves their SMS in the queue', () => {
    const old = NOW - (INBOX_KEEP_DAYS + 1) * DAY
    const plan = planInboxSync(
      [row('a', 2, old), row('x', 3, old)],
      [sms('a', old), sms('b', old)],
      new Set(['a', 'b']),
      { a: old },
      NOW
    )

    expect(plan.remove.map(item => item.id)).toEqual(['a', 'x'])
    expect(plan.handled).toEqual([])
    expect(plan.append).toEqual([])
    expect(plan.uploaded).toEqual({})
  })

  it('keeps a row whose date was edited into text', () => {
    const plan = planInboxSync([row('x', 2, Number.NaN)], [], new Set(), {}, NOW)

    expect(plan.remove).toEqual([])
  })
})
