import type { AccessMessage } from '@/lib/database.types';

/** How many messages from the other side came after the last one seen on this device. */
export function unreadCount(messages: AccessMessage[], iAmAdmin: boolean, seenId: number): number {
  return messages.filter((m) => m.from_admin !== iAmAdmin && m.id > seenId).length;
}
