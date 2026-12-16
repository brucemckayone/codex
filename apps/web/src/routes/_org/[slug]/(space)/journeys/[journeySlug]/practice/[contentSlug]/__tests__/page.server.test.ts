/**
 * The old in-course practice address leads into the inside of its portal, at
 * that practice (Codex-4mxee.11.1). Its gates (entry, a disputed lesson's
 * notice, the stream's view check) moved with the page: the inside's load
 * test (`dashboard/__tests__/page.server.test.ts`) holds them.
 *
 * `@sveltejs/kit` is deliberately NOT mocked: the real `redirect()` throws.
 */
import { describe, expect, it } from 'vitest';

type LoadInput = Parameters<typeof import('../+page.server').load>[0];

function eventFor(path: string): LoadInput {
  const url = new URL(`http://acme.lvh.me:3000${path}`);
  const [, , journeySlug, , contentSlug] = url.pathname.split('/');
  return {
    params: { slug: 'acme', journeySlug, contentSlug },
    url,
  } as unknown as LoadInput;
}

describe('the old practice address', () => {
  it('leads to the inside at that practice, reading nothing', async () => {
    const { load } = await import('../+page.server');
    expect(() =>
      load(eventFor('/journeys/rootwork/practice/ground-breath'))
    ).toThrow(
      expect.objectContaining({
        status: 303,
        location: '/journeys/rootwork/dashboard?at=ground-breath',
      })
    );
  });

  it('keeps a shared link’s own query, and the practice it names wins over an old at', async () => {
    const { load } = await import('../+page.server');
    expect(() =>
      load(
        eventFor('/journeys/rootwork/practice/ground-breath?at=home&ref=mail')
      )
    ).toThrow(
      expect.objectContaining({
        status: 303,
        location: '/journeys/rootwork/dashboard?at=ground-breath&ref=mail',
      })
    );
  });
});
