import { afterEach, describe, expect, it, vi } from 'vitest';
import { onlyThisMac } from './only-this-mac';

const OUTSIDE = 'https://content-api.revelations.studio/api/content/public';

describe('asking from a test', () => {
  const left = vi.fn(async () => new Response('here'));
  const ask = onlyThisMac(left as unknown as typeof fetch);
  afterEach(() => {
    left.mockClear();
  });

  it.each([
    ['an address', OUTSIDE],
    ['a URL', new URL(OUTSIDE)],
    ['a Request', new Request(OUTSIDE, { method: 'POST' })],
    ['one that only looks like this machine', 'https://localhost.example.com/'],
    ['one that ends in its name without the dot', 'https://notlvh.me/'],
  ])('refuses %s that is not this machine’s, and nothing leaves', async (_what, asked) => {
    await expect(ask(asked)).rejects.toThrow('A test asked https://');
    expect(left).not.toHaveBeenCalled();
  });

  it('says which address, and not what stood in its query', async () => {
    const said = await ask(`${OUTSIDE}?token=secret`).catch(String);
    expect(said).toContain(OUTSIDE);
    expect(said).not.toContain('secret');
  });

  it.each([
    'http://localhost:4001/health',
    'http://127.0.0.1:4001/health',
    'http://[::1]:4001/health',
    'http://of-blood-and-bones.lvh.me:3000/',
    new Request('http://lvh.me:3000/', { method: 'POST' }),
    'data:text/plain,here',
  ])('lets %s through as it was asked', async (asked) => {
    const init = { headers: { a: 'b' } };
    await ask(asked, init);
    expect(left).toHaveBeenCalledWith(asked, init);
  });

  it('stands under every test, and comes back after one that had its own', async () => {
    vi.stubGlobal('fetch', async () => new Response('mine'));
    expect(await (await fetch(OUTSIDE)).text()).toBe('mine');
    vi.unstubAllGlobals();
    await expect(fetch(OUTSIDE)).rejects.toThrow('A test asked');
  });
});
