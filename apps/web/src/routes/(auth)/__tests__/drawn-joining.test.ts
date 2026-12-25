// @vitest-environment node

/**
 * Where the drawn pages come in, and nowhere else: only on the address of a
 * space that has the look. And the one thing they ask of an action that
 * today's do not: a password given once.
 */
import { LOOK_KEY } from '@codex/validation/pure';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { read } = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('$lib/look/drawn/joining/all', () => ({ joining: read }));

import { load } from '../+layout';
import { actions } from '../register/+page.server';

const space = (slug: string, look?: string) => ({
  slug,
  name: slug,
  brandFineTune: {
    tokenOverrides: look ? JSON.stringify({ [LOOK_KEY]: look }) : null,
  },
});
const opened = (branding: unknown) =>
  load({ data: { branding }, depends: vi.fn() } as never) as Promise<{
    joining: unknown;
    branding: unknown;
  }>;

beforeEach(() => {
  read.mockReset();
  read.mockResolvedValue({ Shell: 'theirs' });
});

describe('who draws these pages', () => {
  it('a space with the look draws its own, beside what the page always had', async () => {
    const MARROW = space('of-blood-and-bones', 'drawn');
    expect(await opened(MARROW)).toEqual({
      branding: MARROW,
      joining: { Shell: 'theirs' },
    });
  });

  it.each([
    ['the platform', null],
    ['a space without it', space('of-blood-and-bones')],
    ['a space that may not choose one', space('studio-alpha', 'drawn')],
  ])('%s has today’s, and downloads none of ours', async (_, branding) => {
    expect((await opened(branding)).joining).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('if ours cannot be read, they can still sign in', async () => {
    read.mockRejectedValue(new Error('gone'));
    const data = await opened(space('of-blood-and-bones', 'drawn'));
    expect(data.joining).toBeNull();
  });
});

describe('one password when joining', () => {
  async function join(fields: Record<string, string>) {
    const sent = vi.fn(
      async (..._: unknown[]) => new Response('{}', { status: 500 })
    );
    vi.stubGlobal('fetch', sent);
    const body = new FormData();
    for (const [name, value] of Object.entries(fields)) body.set(name, value);
    const url = new URL('http://of-blood-and-bones.lvh.me:3000/register');
    const answer = await actions.default?.({
      request: new Request(url, { method: 'POST', body }),
      url,
      cookies: { set: vi.fn() },
      platform: undefined,
    } as never);
    vi.unstubAllGlobals();
    return { answer, sent };
  }
  const person = { email: 'sam@example.com', password: 'river-stone-7' };

  it('given once, it is enough', async () => {
    const { sent } = await join(person);
    expect(sent).toHaveBeenCalledOnce();
  });

  it('given twice, the two must still be the same', async () => {
    const { answer, sent } = await join({
      ...person,
      confirmPassword: 'another-7',
    });
    expect(sent).not.toHaveBeenCalled();
    expect(answer).toMatchObject({ status: 400 });
  });
});
