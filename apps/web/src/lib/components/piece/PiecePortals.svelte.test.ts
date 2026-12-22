/**
 * @vitest-environment jsdom
 *
 * The piece page's portals (Codex-4mxee.9.2; prototype H, kit/piece.js
 * `portalsPart`): a row draws its cover, and no box at all without one; a
 * portal you are in shows how far you are, any other what it takes.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('$app/state', () => ({
  page: { url: new URL('http://of-blood-and-bones.lvh.me:3000/content/x') },
}));

import type { PiecePortal } from '$lib/piece/piece-page';
import PiecePortals from './PiecePortals.svelte';

const row = (overrides: Partial<PiecePortal>): PiecePortal => ({
  id: 'c1',
  slug: 'bone-deep',
  title: 'Bone Deep',
  organizationSlug: 'of-blood-and-bones',
  coverImageUrl: null,
  place: null,
  mine: null,
  takes: null,
  ...overrides,
});

let component: ReturnType<typeof mount> | null = null;

async function render(rows: PiecePortal[]): Promise<void> {
  component = mount(PiecePortals, {
    target: document.body,
    props: { portals: Promise.resolve(rows), free: false },
  });
  // The block is streamed: let the promise land, then draw.
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
}

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

describe('PiecePortals', () => {
  test('a row with a cover draws it, at the small size', async () => {
    await render([
      row({ coverImageUrl: 'https://cdn.test/courses/c1/cover/n/md.webp' }),
    ]);
    const card = document.querySelector('.piece-portals__card');
    expect(card?.querySelector('img')?.getAttribute('src')).toBe(
      'https://cdn.test/courses/c1/cover/n/sm.webp'
    );
    expect(card?.classList.contains('piece-portals__card--bare')).toBe(false);
  });

  test('a row without a cover draws no box at all', async () => {
    await render([row({})]);
    const card = document.querySelector('.piece-portals__card');
    expect(card?.querySelector('img')).toBeNull();
    expect(card?.querySelectorAll('[aria-hidden="true"]')).toHaveLength(0);
    expect(card?.classList.contains('piece-portals__card--bare')).toBe(true);
  });

  test('a portal you are not in says what it takes; one of yours how far you are', async () => {
    await render([
      row({ id: 'a', takes: '£120.00' }),
      row({
        id: 'b',
        slug: 'salt',
        title: 'Salt',
        mine: { percent: 50, done: 2, total: 4 },
      }),
    ]);
    const [theirs, yours] = document.querySelectorAll('.piece-portals__card');
    expect(theirs?.querySelector('[data-pc="portal-takes"]')?.textContent).toBe(
      '£120.00'
    );
    expect(yours?.querySelector('[data-pc="portal-takes"]')).toBeNull();
    expect(yours?.textContent).toContain('You are 2 of 4 in.');
  });
});
