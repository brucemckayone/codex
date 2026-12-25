/**
 * @vitest-environment happy-dom
 */
import { flushSync, hydrate, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { ownPicture } from './own-picture';
import Photo from './Photo.svelte';

const THEIRS = 'https://cdn.test/a/content-thumbnails/a/md.webp';
const OWN = 'https://cdn.test/a/content-thumbnails/b/md.webp';

let app: Record<string, unknown> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

describe('a picture the server drew for another piece', () => {
  it('is its own once the browser has the page', () => {
    // As the server writes it. The same <img> is kept: this is a page taken
    // over, not one drawn again.
    document.body.innerHTML = `<!--[--><span class="ink-edge "><!--[0--><img src="${THEIRS}" srcset="${THEIRS} 400w" sizes="17rem" alt="" decoding="async" loading="lazy"/><!--]--></span><!--]-->`;
    const before = document.querySelector('img');
    app = hydrate(Photo, {
      target: document.body,
      props: { src: OWN, kind: 'video' },
    });
    flushSync();
    const after = document.querySelector('img');
    expect(after).toBe(before);
    expect(after?.getAttribute('src')).toBe(OWN);
    expect(after?.getAttribute('srcset') ?? '').not.toContain(THEIRS);
  });

  it('is not asked for again where the server was right', () => {
    const img = document.createElement('img');
    img.setAttribute('src', OWN);
    let writes = 0;
    img.setAttribute = (() => {
      writes += 1;
    }) as unknown as typeof img.setAttribute;
    ownPicture(OWN)(img);
    expect(writes).toBe(0);
  });
});
