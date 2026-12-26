import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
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
    expect(box.matches('.photo:has(> img)')).toBe(true);
    const sheet = readFileSync(
      join(import.meta.dirname, '../styles/parts.css'),
      'utf8'
    );
    expect(sheet).toMatch(/\.photo > img \{\s*background: var\(--color-line/);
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
