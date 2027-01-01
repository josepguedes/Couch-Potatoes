import { describe, expect, it } from 'vitest';
import { isWrongFeed } from './wrongFeeds';

const stream = (title: string) => ({ title, name: null });

describe('feeds that show another channel', () => {
  it('leaves out the feed of another channel, served in any way', () => {
    expect(isWrongFeed(stream('[🏠] SPORT TV 1 (2) (Clean)'))).toBe(true);
    expect(isWrongFeed(stream('[⚡] SPORT TV 1 (2) (No-Freeze)'))).toBe(true);
    expect(isWrongFeed(stream('[🏠] SPORT TV 4 HD (Clean)'))).toBe(true);
  });
  it('keeps the others of the same channel', () => {
    expect(isWrongFeed(stream('[🏠] SPORT TV 1 (1) (Clean)'))).toBe(false);
    expect(isWrongFeed(stream('[🏠] SPORT TV 1 HD (Clean)'))).toBe(false);
    expect(isWrongFeed(stream('[🏠] SPORT TV 3 (2) (Clean)'))).toBe(false);
  });
});
