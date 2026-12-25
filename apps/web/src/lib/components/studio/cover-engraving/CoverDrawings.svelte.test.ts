/** The two drawings under a cover: what each state shows, and what it offers. */
import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { DrawingFailure, DrawingStep } from './cover-drawings.svelte';

const PAGE_ID = '00000000-0000-4000-8000-0000000000b0';
const KEPT = {
  paper: 'https://cdn.test/p.webp',
  dark: 'https://cdn.test/d.webp',
  inks: 'ink1',
};

const steps = new SvelteMap<string, DrawingStep>();
const failures = new SvelteMap<string, DrawingFailure>();
const draw = vi.fn();
const getJourneySellMedia = vi.fn();

vi.mock('./cover-drawings.svelte', () => ({
  coverDrawings: {
    step: (id: string) => steps.get(id) ?? null,
    failure: (id: string) => failures.get(id) ?? null,
    draw: (id: string) => draw(id),
  },
}));
vi.mock('$lib/remote/journeys.remote', () => ({
  getJourneySellMedia: (input: unknown) => getJourneySellMedia(input),
}));

const { sellMedia } = await import('$lib/page-builder/sell-media-store.svelte');
const CoverDrawings = (await import('./CoverDrawings.svelte')).default;

let component: ReturnType<typeof mount> | null = null;

async function show(coverEngraving: unknown = null) {
  getJourneySellMedia.mockResolvedValue({
    coverImageUrl: 'https://cdn.test/lg.webp',
    coverEngraving,
  });
  await sellMedia.open(PAGE_ID);
  component = mount(CoverDrawings, {
    target: document.body,
    props: { pageId: PAGE_ID },
  });
  flushSync();
}

const pictures = () =>
  [...document.querySelectorAll('img')].map((img) => img.src);
const button = () => document.querySelector('button');
const status = () => document.querySelector('[role="status"]');

afterEach(() => {
  if (component) unmount(component);
  component = null;
  sellMedia.close();
  steps.clear();
  failures.clear();
  draw.mockReset();
  document.body.innerHTML = '';
});

describe('CoverDrawings', () => {
  test('drawn: both, each named for its pages, and nothing to press', async () => {
    await show(KEPT);
    expect(pictures()).toEqual([KEPT.paper, KEPT.dark]);
    expect(
      [...document.querySelectorAll('figcaption')].map((el) => el.textContent)
    ).toEqual(['On light pages', 'On dark pages']);
    expect(button()).toBeNull();
    expect(status()?.textContent).toBe('');
  });

  test('a cover from before drawings: says so, and offers to draw it', async () => {
    await show();
    expect(pictures()).toEqual([]);
    expect(status()?.textContent).toBe('This picture isn’t drawn yet.');
    expect(button()?.textContent?.trim()).toBe('Draw it');
  });

  test('pressed: it draws this portal, keeps focus on its words, and shows the pair', async () => {
    draw.mockResolvedValue({ ok: true, coverEngraving: KEPT });
    await show();
    button()?.click();
    expect(draw).toHaveBeenCalledWith(PAGE_ID);
    expect(document.activeElement).toBe(status());
    await vi.waitFor(() => expect(pictures()).toHaveLength(2));
    expect(button()).toBeNull();
  });

  test('while it is drawn: it says each step, offers nothing, then says it is ready', async () => {
    await show();
    for (const [step, words] of [
      ['waiting', /^Waiting for another cover/],
      ['drawing', /^Drawing your picture/],
      ['keeping', /^Saving the drawings/],
    ] as const) {
      steps.set(PAGE_ID, step);
      flushSync();
      expect(status()?.textContent).toMatch(words);
      expect(button()).toBeNull();
    }
    steps.delete(PAGE_ID);
    sellMedia.applyCoverEngraving(PAGE_ID, KEPT);
    flushSync();
    expect(status()?.textContent).toBe('The drawings are ready');
  });

  test.each([
    [{ why: 'unreadable' }, 'couldn’t be read'],
    [{ why: 'undrawn' }, 'couldn’t draw the picture'],
    [{ why: 'busy' }, 'Wait a minute'],
    [{ why: 'unsent' }, 'Check your connection'],
    [{ why: 'refused', message: 'It is over 600 KB.' }, 'It is over 600 KB.'],
  ] as const)('%o: says why, and offers to try again', async (failure, words) => {
    failures.set(PAGE_ID, failure);
    await show();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      words
    );
    expect(button()?.textContent?.trim()).toBe('Try again');
    expect(status()?.textContent).toBe('');
  });

  test('drawn in an older red: still shown, with an offer to draw it again', async () => {
    await show({ ...KEPT, inks: 'ink0' });
    expect(pictures()).toHaveLength(2);
    expect(button()?.textContent?.trim()).toBe('Draw it again');
  });
});
