import { describe, expect, it, vi } from 'vitest';
import { MAX_TEXT, readMessage } from './room';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('the chat of a transmission', () => {
  it('takes only whole messages, and no longer than allowed', () => {
    expect(readMessage({ id: '1', name: 'Ana', text: '  ' })).toBeNull();
    expect(readMessage({ id: '1', name: 'Ana' })).toBeNull();
    expect(readMessage({ id: '1', name: 'Ana', text: 'a'.repeat(999) })!.text).toHaveLength(
      MAX_TEXT,
    );
  });
});
