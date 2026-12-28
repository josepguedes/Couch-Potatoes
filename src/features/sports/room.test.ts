import { describe, expect, it, vi } from 'vitest';
import { holds, MAX_TEXT, readMessage } from './room';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('the chat of a transmission', () => {
  const said = { id: '1', user: 'u', name: 'Ana', text: 'ola' };

  it('takes only whole messages, and no longer than allowed', () => {
    expect(readMessage({ ...said, text: '  ' })).toBeNull();
    expect(readMessage({ id: '1', name: 'Ana', text: 'ola' })).toBeNull();
    expect(readMessage({ ...said, text: 'a'.repeat(999) })!.text).toHaveLength(MAX_TEXT);
  });

  it('knows only the roles and pictures there are', () => {
    expect(readMessage({ ...said, role: 'member', avatar: '<svg>' })).toMatchObject({
      role: null,
      avatar: null,
    });
    expect(readMessage({ ...said, role: 'owner' })!.role).toBe('owner');
  });

  it('lets a silence end, but not a ban', () => {
    expect(holds(null)).toBe(false);
    expect(holds({ until: null })).toBe(true);
    expect(holds({ until: '2026-01-01T00:00:00Z' }, Date.parse('2026-01-02'))).toBe(false);
  });
});
