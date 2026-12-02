import { useEffect } from 'react'

import { useRoutedPendingSms } from './useRoutedPendingSms'
import { useWorkspaceResolution } from './useWorkspaceType'
import { syncSmsInbox } from '../services/bankSmsInbox'
import { isBankSmsAvailable, type BankSmsItem } from '../services/bankSmsNative'
import { getBankSmsPrefs } from '../services/bankSmsPrefs'
import { getSettings } from '../services/settings'
import { useBankSmsStore } from '../stores/bankSmsStore'

let running: Promise<void> | null = null
let again: { spreadsheetId: string; pending: BankSmsItem[] } | null = null

/** One pass at a time; the newest queue seen meanwhile gets one more pass after it. */
function runSync(spreadsheetId: string, pending: BankSmsItem[]): void {
  if (running) {
    again = { spreadsheetId, pending }

    return
  }

  running = syncSmsInbox(spreadsheetId, pending)
    .then(left => {
      if (left) void useBankSmsStore.getState().refresh()
    })
    .catch(() => {
      // Offline or the sheet refused: the next refresh (resume, an SMS answered) tries again.
    })
    .finally(() => {
      running = null

      const next = again

      again = null
      if (next) runSync(next.spreadsheetId, next.pending)
    })
}

/**
 * Android, personal book: mirror the bank SMS queue into «پیامک_ورودی» after every queue read
 * (start, resume, an SMS answered), so the web sees it. «ارسال پیامک به شیت» turns it off.
 */
export function useSmsInboxSync(): void {
  const pending = useRoutedPendingSms()
  const loaded = useBankSmsStore(state => state.loaded)
  const personal = useWorkspaceResolution() === 'personal'

  useEffect(() => {
    // Before the first read the empty queue would look like every SMS was answered.
    if (!loaded || !personal || !isBankSmsAvailable()) return

    const { enabled, inboxEnabled } = getBankSmsPrefs()
    const spreadsheetId = getSettings()?.spreadsheetId

    if (enabled && inboxEnabled && spreadsheetId) runSync(spreadsheetId, pending)
  }, [pending, loaded, personal])
}
