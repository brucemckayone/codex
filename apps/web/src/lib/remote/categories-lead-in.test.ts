// @vitest-environment node

/**
 * The few words that lead a topic's name, on their way through the studio's
 * forms and out to the pages. The one that matters most: a form that has no
 * such box, or was opened before there was one, must not wipe them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';

vi.mock('$lib/server/api', async () => vi.importActual('$lib/server/api'));
vi.mock('$lib/observability', () => ({
  logger: {
    startTimer: vi.fn(() => ({ end: vi.fn() })),
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));
// A form as SvelteKit calls it: its schema first, then its handler.
const remote =
  (type: string) =>
  (schema: z.ZodType, handler: (input: unknown) => Promise<unknown>) =>
    Object.assign(
      type === 'form'
        ? (fields: unknown) => handler(schema.parse(fields))
        : (input: unknown) =>
            Object.assign(handler(input), { refresh: vi.fn() }),
      { __: { type, id: '', name: '' } }
    );
vi.mock('$app/server', () => ({
  command: remote('command'),
  form: remote('form'),
  query: remote('query'),
  getRequestEvent: () => ({
    platform: { env: {} },
    cookies: { get: vi.fn() },
    locals: { user: { id: 'u1', role: 'creator' } },
    url: new URL('http://space.lvh.me:3000/studio/categories'),
  }),
}));

const { createCategoryForm, getPublicCategories, updateCategoryForm } =
  (await import('./categories.remote')) as unknown as Record<
    string,
    (input: unknown) => Promise<unknown>
  >;

const ORG = '33333333-3333-4333-8333-333333333333';
const TOPIC = {
  id: '4d000000-0000-4000-8000-0000000000c5',
  name: 'Bone',
  slug: 'bone',
  description: null,
  icon: null,
  sortOrder: 0,
  coverImageUrl: null,
  contentCount: 3,
};
const FIELDS = {
  organizationId: ORG,
  categoryId: TOPIC.id,
  name: 'Bone',
  description: 'Of bones',
  icon: '',
  sortOrder: '2',
};

let sent: Record<string, unknown> | undefined;
beforeEach(() => {
  sent = undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: unknown, init?: RequestInit) => {
      if (init?.body) sent = JSON.parse(String(init.body));
      const data = init?.body ? TOPIC : [{ ...TOPIC, leadIn: 'To mend' }];
      return new Response(JSON.stringify({ data, items: [] }), {
        headers: { 'Content-Type': 'application/json' },
      });
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('a topic’s lead-in, from the studio', () => {
  it('is not sent by a form without the box, so what is stored stays', async () => {
    expect(await updateCategoryForm(FIELDS)).toMatchObject({ success: true });
    expect(sent).toMatchObject({ name: 'Bone', description: 'Of bones' });
    expect(sent).not.toHaveProperty('leadIn');
  });

  it('is cleared by an empty box', async () => {
    await updateCategoryForm({ ...FIELDS, leadIn: '  ' });
    expect(sent).toMatchObject({ leadIn: null });
  });

  it.each([
    ['the update', () => updateCategoryForm],
    ['the first save', () => createCategoryForm],
  ])('goes with %s, trimmed', async (_which, form) => {
    await form()({ ...FIELDS, leadIn: ' To mend ' });
    expect(sent).toMatchObject({ leadIn: 'To mend' });
  });

  it('is refused, in words, when it is too long', async () => {
    expect(
      await updateCategoryForm({ ...FIELDS, leadIn: 'a'.repeat(41) })
    ).toEqual({
      success: false,
      error: 'Lead-in must be 40 characters or less',
    });
    expect(sent).toBeUndefined();
  });
});

it('reaches the public pages with the topic', async () => {
  expect(await getPublicCategories(ORG)).toEqual([
    expect.objectContaining({ name: 'Bone', leadIn: 'To mend' }),
  ]);
});
