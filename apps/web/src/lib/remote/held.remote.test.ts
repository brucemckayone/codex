// @vitest-environment node

/**
 * Which of these pieces the person signed in may open: asked about them alone,
 * in one call, and what could not be read says so and is never "no".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const canViewEach = vi.hoisted(() => vi.fn());
const locals = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock('$lib/server/api', () => ({
  createServerApi: vi.fn(() => ({ access: { canViewEach } })),
  serverApiUrl: vi.fn(() => ''),
}));
vi.mock('$lib/observability', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
type Schema = { parse: (value: unknown) => unknown };
vi.mock('$app/server', () => ({
  command: vi.fn((schema: Schema, fn: (arg: unknown) => unknown) =>
    Object.assign((arg: unknown) => fn(schema.parse(arg)), {
      __: { type: 'command', id: '', name: '' },
    })
  ),
  getRequestEvent: vi.fn(() => ({
    platform: { env: {} },
    cookies: {},
    locals,
  })),
}));

const { readMayOpenNow } = (await import('./held.remote')) as unknown as {
  readMayOpenNow: (ids: string[]) => Promise<(boolean | null)[]>;
};
const id = (n: number) =>
  `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;

beforeEach(() => {
  canViewEach.mockReset();
  locals.user = { id: 'me' };
});

describe('readMayOpenNow', () => {
  it('answers for each, in the order asked, with one call for all', async () => {
    canViewEach.mockResolvedValue([id(1)]);
    expect(await readMayOpenNow([id(3), id(1), id(2)])).toEqual([
      false,
      true,
      false,
    ]);
    expect(canViewEach.mock.calls).toEqual([[[id(3), id(1), id(2)]]]);
  });

  it('not read is null for each of them, and never no', async () => {
    canViewEach.mockRejectedValue(new Error('down'));
    expect(await readMayOpenNow([id(1), id(2)])).toEqual([null, null]);
  });

  it('asks nothing for a visitor, and says nothing of them', async () => {
    locals.user = null;
    expect(await readMayOpenNow([id(1)])).toEqual([null]);
    expect(canViewEach).not.toHaveBeenCalled();
  });

  it('refuses more than a page of cards, and what is no id', () => {
    const many = Array.from({ length: 25 }, (_, n) => id(n));
    expect(() => readMayOpenNow(many)).toThrow();
    expect(() => readMayOpenNow(['../me'])).toThrow();
    expect(canViewEach).not.toHaveBeenCalled();
  });
});
