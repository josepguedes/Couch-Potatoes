import { describe, expect, it } from 'vitest';
import { askFirst, currentQuestion } from './confirm';

describe('askFirst', () => {
  it('gives the answer and closes', async () => {
    const asked = askFirst('Sure?', 'Delete');
    expect(currentQuestion()?.text).toBe('Sure?');
    currentQuestion()!.answer(true);
    expect(await asked).toBe(true);
    expect(currentQuestion()).toBeNull();
  });
  it('a second question answers the first with no', async () => {
    const first = askFirst('One?', 'Yes');
    void askFirst('Two?', 'Yes');
    expect(await first).toBe(false);
    expect(currentQuestion()?.text).toBe('Two?');
  });
});
