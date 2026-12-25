// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));

import { sheetIsHere } from './sheet-is-here';

const preloads = () =>
  [...document.head.querySelectorAll('link')].filter(
    (link) => link.rel === 'preload' && link.getAttribute('as') === 'style'
  );
const addresses = () => preloads().map((link) => link.getAttribute('href'));
/** The newest one asked for comes, or does not. */
async function say(what: 'load' | 'error') {
  preloads().at(-1)?.dispatchEvent(new Event(what));
  await new Promise((done) => setTimeout(done, 0));
}
afterEach(() => {
  document.head.innerHTML = '';
});

describe('a stylesheet before its page', () => {
  it('is waited for until it is in, and asked for once', async () => {
    const came = vi.fn();
    void Promise.resolve(sheetIsHere('/a.css')).then(came);
    void sheetIsHere('/a.css');
    expect(addresses()).toEqual(['/a.css']);
    await Promise.resolve();
    expect(came).not.toHaveBeenCalled();
    await say('load');
    expect(came).toHaveBeenCalledWith('/a.css');
  });

  it('that was dropped once is linked from the address it came by, there and after', async () => {
    const wait = sheetIsHere('/b.css');
    await say('error');
    // The browser has made up its mind about the first address.
    const [, second] = addresses();
    expect(second).toMatch(/^\/b\.css\?again=\d+$/);
    await say('load');
    expect(await wait).toBe(second);
    expect(await sheetIsHere('/b.css')).toBe(second);
    expect(preloads()).toHaveLength(2);
  });

  it('never keeps a page away, nor hands it an address that has failed', async () => {
    const wait = sheetIsHere('/d.css');
    await say('error');
    await say('error');
    const linked = await wait;
    expect(linked).toMatch(/^\/d\.css\?again=/);
    expect(addresses()).not.toContain(linked);
    // The next page that needs it asks again.
    void sheetIsHere('/d.css');
    expect(preloads()).toHaveLength(3);
  });

  it('is not waited for longer than three seconds when the line stalls', async () => {
    vi.useFakeTimers();
    try {
      const came = vi.fn();
      void Promise.resolve(sheetIsHere('/e.css')).then(came);
      await vi.advanceTimersByTimeAsync(2900);
      expect(came).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      // The one on its way: another address would begin again from nothing.
      expect(came).toHaveBeenCalledWith('/e.css');
      expect(addresses()).toEqual(['/e.css']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('that dresses the page already is not fetched again under the browser build’s name', () => {
    const linked = (href: string) =>
      vi
        .spyOn(document, 'styleSheets', 'get')
        .mockReturnValue([{ href }] as unknown as StyleSheetList);
    const here = `${location.origin}/_app/immutable/assets/`;
    linked(`${here}look.etltfc5n.css`);
    expect(sheetIsHere('/_app/immutable/assets/look.fffrnrgu.css')).toBe(
      '/_app/immutable/assets/look.fffrnrgu.css'
    );
    expect(preloads()).toHaveLength(0);
    // Another sheet is not taken for it.
    void sheetIsHere('/_app/immutable/assets/foryou.oiy2rt1t.css');
    expect(preloads()).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it('is only fetched: the page being left keeps its own dress', () => {
    void sheetIsHere('/c.css');
    expect(
      document.head.querySelectorAll('link[rel="stylesheet"]')
    ).toHaveLength(0);
  });
});
