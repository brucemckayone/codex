import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { JourneyCardView } from '$lib/page-builder';
import PortalGate from './PortalGate.svelte';

const PORTAL = {
  pageId: 'p',
  slug: 'bone-deep',
  title: 'Bone Deep',
  kicker: null,
  tagline: null,
  courseId: 'c',
  practiceCount: 4,
  stageCount: 3,
  coverImageUrl: null,
  coverEngraving: {
    paper: 'http://a.test/paper.avif',
    dark: 'http://a.test/dark.avif',
  },
} as JourneyCardView;

let drawn: Record<string, unknown> | null = null;
function show(more: Partial<JourneyCardView> = {}) {
  drawn = mount(PortalGate, {
    target: document.body,
    props: { portal: { ...PORTAL, ...more }, href: '/journeys/bone-deep' },
  });
  flushSync();
  return document.body.querySelector<HTMLElement>('.px__p');
}
const waits = (place: HTMLElement | null) => place?.hasAttribute('data-waits');
afterEach(() => {
  if (drawn) void unmount(drawn);
  drawn = null;
  vi.restoreAllMocks();
});

describe('a portal’s drawing, on its way', () => {
  it('has a quiet place with a torn edge, and no light in it', () => {
    const place = show();
    expect(waits(place)).toBe(true);
    expect(place?.classList.contains('ink-edge')).toBe(true);
    const sheet = readFileSync(
      join(import.meta.dirname, '../styles/into.css'),
      'utf8'
    );
    expect(sheet).toContain(
      '.px .px__p[data-waits]{background:var(--color-line-faint)}'
    );
    expect(sheet).toContain('.px .px__p[data-waits] i{opacity:0}');
  });

  it('has neither once it has come: the drawing lies on the page, with its light', () => {
    const place = show();
    // The one the light or the dark shows; the other is never fetched.
    place?.querySelector('.dr-eng--dark')?.dispatchEvent(new Event('load'));
    flushSync();
    expect(waits(place)).toBe(false);
    expect(place?.classList.contains('ink-edge')).toBe(false);
    expect(place?.querySelector('i')).not.toBeNull();
  });

  it('is known to be in when it was before the page could hear it land', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(
      true
    );
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(
      960
    );
    expect(waits(show())).toBe(false);
  });

  it('leaves no place, and nothing that waits, when it does not load', () => {
    const place = show();
    for (const img of place?.querySelectorAll('img') ?? []) {
      img.dispatchEvent(new Event('error'));
    }
    flushSync();
    expect(document.body.querySelector('.px__p')).toBeNull();
    expect(document.body.querySelector('.px--bare')).not.toBeNull();
  });

  it('has no place where there is none', () => {
    expect(show({ coverEngraving: null })).toBeNull();
  });
});
