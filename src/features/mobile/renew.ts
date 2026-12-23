const KEY = 'cp.mobile.renewedAt';
const SNOOZE = 'cp.mobile.renewSnooze';
const DAY = 86_400_000;
/** The free Apple ID lets the app live 7 days; the reminder starts on day 5. */
export const REMIND_AFTER_DAYS = 5;

/** Whether the "renew the app" reminder is due; also starts the clock on first run. */
export function renewDue(now: number, store: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  const stored = store.getItem(KEY);
  if (stored === null) {
    store.setItem(KEY, String(now));
    return false;
  }
  if (now < Number(store.getItem(SNOOZE) ?? 0)) return false;
  return now - Number(stored) >= REMIND_AFTER_DAYS * DAY;
}

export function markRenewed(now: number, store: Pick<Storage, 'setItem' | 'removeItem'>) {
  store.setItem(KEY, String(now));
  store.removeItem(SNOOZE);
}

export function snoozeRenew(now: number, store: Pick<Storage, 'setItem'>) {
  store.setItem(SNOOZE, String(now + DAY));
}
