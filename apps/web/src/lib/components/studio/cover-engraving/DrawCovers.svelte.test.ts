/** "3 covers aren't drawn yet", over the portals list. */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const drawCover = vi.hoisted(() => vi.fn());
vi.mock('$lib/portals/engraving/draw-cover', () => ({ drawCover }));
vi.mock('$lib/remote/journeys.remote', () => ({
  getJourneySellMedia: ({ pageId }: { pageId: string }) => pageId,
  uploadCoverEngraving: async () => ({ ok: true, coverEngraving: DRAWN }),
}));
vi.mock('$lib/remote/query-result', () => ({
  readFreshQuery: async (id: string) => ({
    coverKey: id,
    coverImageUrl: `https://cdn.test/${id}/lg.webp`,
  }),
}));

const DRAWN = { paper: 'p', dark: 'd', inks: 'ink1' };
const { coverDrawings } = await import('./cover-drawings.svelte');
const DrawCovers = (await import('./DrawCovers.svelte')).default;

/** Each test has its own portals: the queue remembers what it drew. */
let at = 0;
const portal = (name: string, over: Record<string, unknown> = {}) => ({
  id: `${name}${at}`,
  title: `Portal ${name}`,
  coverImageUrl: `https://cdn.test/${name}/md.webp`,
  coverEngraving: null,
  ...over,
});

let component: ReturnType<typeof mount> | null = null;

function show(portals: ReturnType<typeof portal>[]) {
  component = mount(DrawCovers, {
    target: document.body,
    props: { portals },
  });
  flushSync();
}

const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const button = () => document.querySelector('button');

beforeEach(() => {
  at += 1;
  drawCover.mockReset();
  drawCover.mockResolvedValue({
    ok: true,
    drawings: { paper: 'P', dark: 'D' },
  });
});

afterEach(async () => {
  await vi.waitFor(() => expect(coverDrawings.running).toBe(false));
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

describe('DrawCovers', () => {
  test('counts only covers with no drawing: not the drawn, nor a portal with no cover', () => {
    show([
      portal('a'),
      portal('b', { coverEngraving: DRAWN }),
      portal('c', { coverImageUrl: null }),
      portal('d', { coverEngraving: { ...DRAWN, inks: 'ink0' } }),
    ]);
    expect(text()).toContain('2 covers aren’t drawn yet');
    expect(button()?.textContent?.trim()).toBe('Draw them');
  });

  test('all drawn: nothing to say and nothing to press', () => {
    show([portal('b', { coverEngraving: DRAWN })]);
    expect(text().trim()).toBe('');
    expect(button()).toBeNull();
  });

  test('pressed: it names each in turn, and none is left to draw', async () => {
    const holds: ((value: unknown) => void)[] = [];
    drawCover.mockImplementation(
      () => new Promise((resolve) => holds.push(resolve))
    );
    show([portal('a'), portal('b')]);
    button()?.click();
    await vi.waitFor(() =>
      expect(text()).toContain('Drawing 1 of 2: Portal a')
    );
    expect(document.activeElement?.getAttribute('role')).toBe('status');
    expect(button()?.textContent?.trim()).toBe('Stop');
    await vi.waitFor(() => expect(holds).toHaveLength(1));

    holds[0]?.({ ok: true, drawings: { paper: 'P', dark: 'D' } });
    await vi.waitFor(() =>
      expect(text()).toContain('Drawing 2 of 2: Portal b')
    );
    await vi.waitFor(() => expect(holds).toHaveLength(2));
    holds[1]?.({ ok: true, drawings: { paper: 'P', dark: 'D' } });
    await vi.waitFor(() => expect(text()).toContain('2 covers drawn'));
    expect(text()).not.toContain('drawn yet');
    expect(button()).toBeNull();
  });

  test('one that failed is named, with the way to its cover', async () => {
    drawCover.mockResolvedValueOnce({ ok: false, why: 'unreadable' });
    show([portal('a'), portal('b')]);
    button()?.click();
    await vi.waitFor(() => expect(text()).toContain('Not drawn'));
    const link = document.querySelector('a');
    expect(link?.textContent).toBe('Portal a');
    expect(link?.getAttribute('href')).toBe(
      `/studio/journeys/a${at}/page?tab=settings`
    );
    expect(text()).toContain('couldn’t be read');
    expect(text()).toContain('1 cover drawn');
  });

  test('left and come back to: the run is still there to see', async () => {
    let settle: (value: unknown) => void = () => {};
    drawCover.mockReturnValueOnce(
      new Promise((resolve) => {
        settle = resolve;
      })
    );
    show([portal('a')]);
    button()?.click();
    await vi.waitFor(() => expect(drawCover).toHaveBeenCalled());
    if (component) unmount(component);
    show([portal('a')]);
    expect(text()).toContain('Drawing 1 of 1: Portal a');
    settle({ ok: true, drawings: { paper: 'P', dark: 'D' } });
    await vi.waitFor(() => expect(text()).toContain('1 cover drawn'));
  });
});
