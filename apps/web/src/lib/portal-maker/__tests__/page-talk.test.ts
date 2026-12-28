/**
 * The maker and the page beside it: what each hears, what neither does, and
 * that a page which starts late is told everything it missed.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type ShownPortal,
  type ToMaker,
  type ToPage,
  talkToMaker,
  talkToPage,
} from '../page-talk';

const HOME = 'https://marrow.example';
const TYPE = 'codex:portal-page:v1';

/** A window that keeps what is posted to it and lets a test speak to it. */
function windowAt(origin = HOME, parent?: object) {
  const ears = new Set<(event: MessageEvent) => void>();
  const posted: { message: Record<string, unknown>; to: string }[] = [];
  const frames: (() => void)[] = [];
  const view = {
    location: { origin },
    addEventListener: (_: string, ear: (event: MessageEvent) => void) =>
      ears.add(ear),
    removeEventListener: (_: string, ear: (event: MessageEvent) => void) =>
      ears.delete(ear),
    postMessage: (message: Record<string, unknown>, to: string) =>
      posted.push({ message, to }),
    requestAnimationFrame: (run: () => void) => frames.push(run),
    cancelAnimationFrame: (id: number) => {
      if (id) frames[id - 1] = () => {};
    },
  } as unknown as Window & { parent: object };
  view.parent = (parent ?? view) as never;
  return {
    view,
    posted,
    ears,
    hears: (data: unknown, source: unknown, from = HOME) => {
      for (const ear of [...ears])
        ear({ data, source, origin: from } as MessageEvent);
    },
    drawFrame: () => {
      for (const run of frames.splice(0)) run();
    },
    said: () => posted.map(({ message }) => message.say),
  };
}
const portal = (page = 'through') => ({ page }) as ShownPortal;

afterEach(() => vi.restoreAllMocks());

describe('the maker', () => {
  const start = () => {
    const page = windowAt();
    const maker = windowAt();
    const heard: ToMaker[] = [];
    const frame = { contentWindow: page.view } as unknown as HTMLIFrameElement;
    const line = talkToPage(
      () => frame,
      (message) => heard.push(message),
      maker.view
    );
    const says = (message: ToMaker, source: unknown = page.view, from = HOME) =>
      maker.hears({ type: TYPE, ...message }, source, from);
    return { page, maker, heard, line, says };
  };

  it('keeps the newest portal and the last place until the page listens, and then says them in order', () => {
    const { page, line, says } = start();
    line.show(portal('one'));
    line.show(portal('two'));
    line.go('stage-1');
    line.go('price');
    expect(page.posted).toEqual([]);
    says({ say: 'ready' });
    expect(page.posted.map(({ message }) => message)).toEqual([
      { type: TYPE, say: 'show', portal: portal('two') },
      { type: TYPE, say: 'go', part: 'price' },
    ]);
    // By name, never to whoever is there.
    expect(page.posted.every(({ to }) => to === HOME)).toBe(true);
  });

  it('makes several changes in one frame one drawing, and goes nowhere ahead of it', () => {
    const { page, maker, line, says } = start();
    line.show(portal());
    says({ say: 'ready' });
    page.posted.length = 0;
    line.show(portal('a'));
    line.show(portal('b'));
    line.go('guide');
    expect(page.posted).toEqual([]);
    maker.drawFrame();
    expect(page.said()).toEqual(['show', 'go']);
    expect(page.posted[0]?.message.portal).toEqual(portal('b'));
    // With nothing waiting, it is asked at once.
    line.write();
    expect(page.said()).toEqual(['show', 'go', 'write']);
  });

  it('tells a page that started again all of it again', () => {
    const { page, maker, line, says } = start();
    line.show(portal());
    says({ say: 'ready' });
    line.lost();
    line.show(portal('later'));
    maker.drawFrame();
    expect(page.said()).toEqual(['show']);
    says({ say: 'ready' });
    expect(page.posted.at(-1)?.message.portal).toEqual(portal('later'));
  });

  it('hears only its own page, at its own address, in these words', () => {
    const { maker, page, heard, line, says } = start();
    says({ say: 'typed', title: 'Quiet water' });
    expect(heard).toEqual([{ type: TYPE, say: 'typed', title: 'Quiet water' }]);
    heard.length = 0;
    says({ say: 'done' }, windowAt().view);
    says({ say: 'done' }, page.view, 'https://elsewhere.example');
    maker.hears({ type: 'another', say: 'done' }, page.view);
    maker.hears({ type: TYPE, say: 'publish' }, page.view);
    maker.hears(null, page.view);
    expect(heard).toEqual([]);
    line.stop();
    says({ say: 'done' });
    expect(heard).toEqual([]);
  });
});

describe('the page', () => {
  it('listens to nothing when it is opened on its own', () => {
    const page = windowAt();
    expect(talkToMaker(vi.fn(), page.view)).toBeNull();
    expect(page.ears.size).toBe(0);
  });

  it('hears only the maker round it, and answers it by name', () => {
    const maker = windowAt();
    const page = windowAt(HOME, maker.view);
    const heard: ToPage[] = [];
    const line = talkToMaker((message) => heard.push(message), page.view);
    const go = { type: TYPE, say: 'go', part: 'price' };
    page.hears(go, windowAt().view);
    page.hears(go, maker.view, 'https://elsewhere.example');
    page.hears({ ...go, say: 'done' }, maker.view);
    expect(heard).toEqual([]);
    page.hears(go, maker.view);
    expect(heard).toEqual([go]);
    line?.tell({ say: 'ready' });
    expect(maker.posted).toEqual([
      { message: { type: TYPE, say: 'ready' }, to: HOME },
    ]);
    line?.stop();
    expect(page.ears.size).toBe(0);
  });
});
