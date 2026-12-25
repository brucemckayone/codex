// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));

import { sheetIsHere } from './sheet-is-here';

const preloads = () =>
  [...document.head.querySelectorAll('link')].filter(
    (link) => link.rel === 'preload' && link.getAttribute('as') === 'style'
  );
afterEach(() => {
  document.head.innerHTML = '';
});

describe('a stylesheet before its page', () => {
  it('is waited for until it is in, and asked for once', async () => {
    let in_ = false;
    const wait = sheetIsHere('/a.css')?.then(() => {
      in_ = true;
    });
    void sheetIsHere('/a.css');
    expect(preloads()).toHaveLength(1);
    await Promise.resolve();
    expect(in_).toBe(false);
    preloads()[0]?.dispatchEvent(new Event('load'));
    await wait;
    expect(in_).toBe(true);
  });

  it('never keeps a page away because it could not be read, and is asked again', async () => {
    const wait = sheetIsHere('/b.css');
    preloads()[0]?.dispatchEvent(new Event('error'));
    await expect(wait).resolves.toBeUndefined();
    void sheetIsHere('/b.css');
    expect(preloads()).toHaveLength(2);
  });

  it('is only fetched: the page being left keeps its own dress', () => {
    void sheetIsHere('/c.css');
    expect(
      document.head.querySelectorAll('link[rel="stylesheet"]')
    ).toHaveLength(0);
  });
});
