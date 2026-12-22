/**
 * A piece's length on the Front speaks through the app's messages (Codex-4mxee
 * review W6), never English written in: the same words today, "14 min" and
 * "9 min read", and a translation's tomorrow.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('$paraglide/messages', async (importOriginal) => {
  const actual = await importOriginal<typeof import('$paraglide/messages')>();
  return {
    ...actual,
    card_meta_minutes: ({ minutes }: { minutes: unknown }) => `${minutes}′`,
    card_meta_read_minutes: ({ minutes }: { minutes: unknown }) =>
      `${minutes}′ to read`,
  };
});

const { lengthOf } = await import('./front-model');

describe('lengthOf', () => {
  it('names a piece’s minutes with the messages', () => {
    expect(lengthOf({ kind: 'video', seconds: 840 })).toBe('14′');
    expect(lengthOf({ kind: 'article', seconds: 540 })).toBe('9′ to read');
  });

  it('names nothing without a length', () => {
    expect(lengthOf({ kind: 'audio', seconds: 0 })).toBe('');
  });
});
