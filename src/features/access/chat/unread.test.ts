import { describe, expect, it } from 'vitest';
import type { AccessMessage } from '@/lib/database.types';
import { unreadCount } from './unread';

const message = (id: number, from_admin: boolean): AccessMessage => ({
  id,
  from_admin,
  user_id: 'u',
  body: 'olá',
  created_at: '2026-12-27T10:00:00Z',
});

describe('unreadCount', () => {
  const chat = [message(1, true), message(2, false), message(3, true)];

  it('counts only the other side', () => {
    expect(unreadCount(chat, false, 0)).toBe(2);
    expect(unreadCount(chat, true, 0)).toBe(1);
  });

  it('skips what was already seen', () => {
    expect(unreadCount(chat, false, 1)).toBe(1);
    expect(unreadCount(chat, true, 3)).toBe(0);
  });
});
