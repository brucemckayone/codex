/**
 * What each new piece is about, with the real store and a server that answers,
 * refuses, or takes its time: a line's place is kept while it is asked for the
 * first time, and never longer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const remote = vi.hoisted(() => ({
  readOrgSetsNow: vi.fn(),
  readOrgWordsNow: vi.fn(),
}));
vi.mock('$lib/remote/org-sets.remote', () => remote);
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://bones.lvh.me:3000/new'), state: {} },
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn() }));
vi.mock('$lib/collections', () => ({
  progressCollection: {},
  useLiveQuery: () => ({ data: [] }),
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: undefined,
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(),
}));

import { _resetOrgCopyForTest, orgCopy } from '$lib/org-copy/org-copy.svelte';
import { _resetOrgWordsForTest } from '$lib/org-copy/words.svelte';
import { aPiece, FOLLOWER } from '../explore/__fixtures__/pieces';
import New from './New.svelte';

const ORG = { id: 'o', slug: 'bones', name: 'Bones' };
const NOW = '2026-12-25T10:00:00.000Z';
const pieces = ['Bone Song', 'Moon Milk'].map((title) =>
  aPiece(title, { publishedAt: '2026-12-24T09:00:00.000Z' })
);
const arrive = (at: number) =>
  orgCopy.take({ orgId: ORG.id, at, catalogue: {} });
const settled = async () => {
  await new Promise((done) => setTimeout(done));
  flushSync();
};

let shown: ReturnType<typeof mount> | null = null;
let root: HTMLElement;
function show() {
  root = document.createElement('div');
  document.body.appendChild(root);
  shown = mount(New, {
    target: root,
    props: {
      data: {
        newSince: {
          ok: true,
          value: { from: NOW, first: false, pieces, total: 2, capped: false },
        },
        access: { ok: true, value: FOLLOWER },
        now: NOW,
      },
      frame: { sets: { catalogue: { kinds: null } } as never, setsLater: null },
      org: ORG,
    },
  });
  flushSync();
}
const waits = () => root.querySelectorAll('.nw__day .skeleton').length;
const lines = () =>
  [...root.querySelectorAll('.nw__day .it__s')].map((l) => l.textContent);

beforeEach(() => {
  _resetOrgCopyForTest();
  _resetOrgWordsForTest();
  remote.readOrgWordsNow.mockReset();
  arrive(1);
});
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  root?.remove();
});

describe('what each new piece is about', () => {
  it('has its place while it is asked for, and then its line, or none', async () => {
    remote.readOrgWordsNow.mockResolvedValue({
      tag: 'a',
      words: { lines: { 'Bone Song': 'A slow song.' }, portals: {} },
    });
    show();
    expect(waits()).toBe(2);
    await settled();
    expect(waits()).toBe(0);
    expect(lines()).toEqual(['A slow song.']);
  });

  it('refused, with nothing kept: no place is left waiting, and it is asked once', async () => {
    remote.readOrgWordsNow.mockRejectedValue(new Error('offline'));
    show();
    expect(waits()).toBe(2);
    for (let i = 0; i < 3; i++) await settled();
    expect(waits()).toBe(0);
    expect(lines()).toEqual([]);
    expect(remote.readOrgWordsNow).toHaveBeenCalledTimes(1);
  });

  it('asked again after that, no gap opens again, and an answer is still drawn', async () => {
    remote.readOrgWordsNow.mockRejectedValueOnce(new Error('offline'));
    show();
    await settled();
    let answer: (said: unknown) => void = () => {};
    remote.readOrgWordsNow.mockReturnValue(
      new Promise((done) => {
        answer = done;
      })
    );
    arrive(2);
    flushSync();
    await settled();
    expect(remote.readOrgWordsNow).toHaveBeenCalledTimes(2);
    expect(lines()).toEqual([]);
    answer({
      tag: 'a',
      words: { lines: { 'Moon Milk': 'Milk.' }, portals: {} },
    });
    await settled();
    expect(lines()).toEqual(['Milk.']);
  });
});
