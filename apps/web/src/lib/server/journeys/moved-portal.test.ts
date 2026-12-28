import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '$lib/observability';
import { movedPortalHook, PORTAL_ROUTE } from './moved-portal';
import { resolveMovedPortal } from './round-d-seam';

vi.mock('./round-d-seam', () => ({ resolveMovedPortal: vi.fn() }));
const moved = vi.mocked(resolveMovedPortal);

interface Visit {
  path?: string;
  route?: string;
  method?: string;
  answer?: Response;
}
const notFound = () => new Response('There is nothing here.', { status: 404 });

async function visit({
  path = '/journeys/of-bone',
  route = PORTAL_ROUTE,
  method = 'GET',
  answer = notFound(),
}: Visit = {}) {
  const url = new URL(`https://space.test${path}`);
  const response = await movedPortalHook({
    event: {
      url,
      request: new Request(url, { method }),
      route: { id: route },
      params: { slug: 'space', journeySlug: 'of-bone' },
      locals: { requestId: 'r1' },
    },
    resolve: async () => answer,
  } as unknown as Parameters<typeof movedPortalHook>[0]);
  return { response, to: response.headers.get('location') };
}

describe('a portal’s page that is not found', () => {
  beforeEach(() => {
    moved.mockReset();
    moved.mockResolvedValue('of-blood-and-bone');
  });

  it('leads on to the same page of the portal, and keeps what the link carried', async () => {
    const pages = [
      ['', ''],
      ['/checkout', '/checkout?path=purchase'],
      ['/checkout/success', '/checkout/success?session_id=cs_1'],
      ['/dashboard', '/dashboard?practice=breath'],
    ];
    for (const [route, rest] of pages) {
      const { response, to } = await visit({
        route: `${PORTAL_ROUTE}${route}`,
        path: `/journeys/of-bone${rest}`,
      });
      expect(response.status).toBe(302);
      expect(to).toBe(`/journeys/of-blood-and-bone${rest}`);
    }
  });

  it('may be kept by nobody: its creator can change the address back', async () => {
    const { response } = await visit();
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it('keeps the cookies the page had set', async () => {
    const answer = notFound();
    answer.headers.append('set-cookie', 'a=1');
    answer.headers.append('set-cookie', 'b=2');
    const { response } = await visit({ answer });
    expect(response.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
  });

  it('stays not found when no portal has left the address', async () => {
    moved.mockResolvedValue(null);
    const answer = notFound();
    expect((await visit({ answer })).response).toBe(answer);
    expect(await answer.text()).toBe('There is nothing here.');
  });

  it('drops the page it had drawn, and leads on when that fails', async () => {
    for (const dropping of [undefined, Promise.reject(new Error('no'))]) {
      dropping?.catch(() => {});
      const cancel = vi.fn(() => dropping);
      const answer = new Response(new ReadableStream({ cancel }), {
        status: 404,
      });
      const { response } = await visit({ answer });
      expect(response.status).toBe(302);
      expect(cancel).toHaveBeenCalledTimes(1);
    }
  });

  it('stays not found, and says so in the logs, when it could not be asked', async () => {
    const said = vi.spyOn(logger, 'error').mockImplementation(() => {});
    moved.mockRejectedValue(new Error('no answer'));
    const answer = notFound();
    expect((await visit({ answer })).response).toBe(answer);
    expect(said).toHaveBeenCalledTimes(1);
    said.mockRestore();
  });

  it('is the only thing that asks', async () => {
    const answers: Visit[] = [
      { answer: new Response('the portal') },
      { answer: new Response('broke', { status: 500 }) },
      { method: 'POST' },
      { route: '/_org/[slug]/(space)/content/[contentSlug]' },
      { route: '/_org/[slug]/studio/journeys/[journeyId]' },
      { route: `${PORTAL_ROUTE}Other` },
    ];
    for (const one of answers) expect((await visit(one)).to).toBeNull();
    expect(moved).not.toHaveBeenCalled();
  });

  // The route is named by its folder: moved, and nothing would lead on any more.
  it('is asked of the route the portal’s page is at', () => {
    expect(existsSync(`src/routes${PORTAL_ROUTE}/+page.server.ts`)).toBe(true);
  });
});
