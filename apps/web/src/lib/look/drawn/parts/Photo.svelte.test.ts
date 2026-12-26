import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Photo from './Photo.svelte';

let drawn: Record<string, unknown> | null = null;
const show = (props: { src: string | null; class?: string }) => {
  drawn = mount(Photo, {
    target: document.body,
    props: { kind: 'video', ...props },
  });
  flushSync();
  return document.body.querySelector('.ink-edge') as HTMLElement;
};
afterEach(() => {
  if (drawn) void unmount(drawn);
  drawn = null;
});

describe("a piece's picture", () => {
  it('has a shape of its own while it is on its way, wherever it stands', () => {
    // Not only on a card, which has a ground of its own.
    const box = show({ src: 'http://a.test/x/thumb.jpg', class: 'it__p' });
    expect(box.matches('.photo[data-waits]:has(> img)')).toBe(true);
    const sheet = readFileSync(
      join(import.meta.dirname, '../styles/parts.css'),
      'utf8'
    );
    expect(sheet).toMatch(
      /\.photo\[data-waits\] > img \{\s*background: var\(--color-line/
    );
  });

  it('has nothing behind it once it has come, so a cut-out lies on the page', () => {
    const box = show({ src: 'http://a.test/x/thumb.jpg' });
    box.querySelector('img')?.dispatchEvent(new Event('load'));
    flushSync();
    expect(box.hasAttribute('data-waits')).toBe(false);
  });

  it('knows a picture that was in before the page could hear it land', () => {
    const whole = vi
      .spyOn(HTMLImageElement.prototype, 'complete', 'get')
      .mockReturnValue(true);
    const wide = vi
      .spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get')
      .mockReturnValue(640);
    const box = show({ src: 'http://a.test/x/thumb.jpg' });
    flushSync();
    expect(box.hasAttribute('data-waits')).toBe(false);
    whole.mockRestore();
    wide.mockRestore();
  });

  it('waits again for the next picture in the same place', () => {
    const props = $state({
      src: 'http://a.test/x/one.jpg',
      kind: 'video' as const,
    });
    drawn = mount(Photo, { target: document.body, props });
    flushSync();
    const box = document.body.querySelector('.ink-edge') as HTMLElement;
    box.querySelector('img')?.dispatchEvent(new Event('load'));
    flushSync();
    expect(box.hasAttribute('data-waits')).toBe(false);
    props.src = 'http://a.test/x/two.jpg';
    flushSync();
    expect(box.hasAttribute('data-waits')).toBe(true);
  });

  it('draws its kind where there is none, or it does not load', () => {
    const none = show({ src: null });
    expect(none.querySelector('.cd__none svg')).not.toBeNull();
    if (drawn) void unmount(drawn);
    const box = show({ src: 'http://a.test/x/thumb.jpg' });
    box.querySelector('img')?.dispatchEvent(new Event('error'));
    flushSync();
    expect(box.querySelector('img')).toBeNull();
    expect(box.querySelector('.cd__none svg')).not.toBeNull();
  });
});
