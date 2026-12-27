/**
 * The browser's copy of the words that New and Search draw: asked for once for
 * each read of the catalogue, with the tag of the ones held, and never lost to
 * a failure or to "these still stand".
 */
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true, dev: false }));
const remote = vi.hoisted(() => ({
  readOrgSetsNow: vi.fn(),
  readOrgWordsNow: vi.fn(),
}));
vi.mock('$lib/remote/org-sets.remote', () => remote);

import { clearUserScopedState } from '$lib/client/user-scoped-state';
import { _resetOrgCopyForTest, orgCopy } from './org-copy.svelte';
import type { OrgWords } from './words';
import { _resetOrgWordsForTest, orgWords } from './words.svelte';

const ORG = { id: 'org-1', slug: 'bones' };
const words = (line: string): OrgWords => ({
  lines: { p1: line },
  portals: { page: ['The first'] },
});
const KEY = 'codex-org-words';
const arrive = (at: number) =>
  orgCopy.take({ orgId: ORG.id, at, catalogue: {} });
/** Let what was asked land. */
const settled = () => new Promise((done) => setTimeout(done));
async function ask() {
  orgWords.ask(ORG);
  await settled();
}

beforeEach(() => {
  _resetOrgCopyForTest();
  _resetOrgWordsForTest();
  remote.readOrgWordsNow.mockReset();
  vi.restoreAllMocks();
});

describe('the words of a space', () => {
  it('are none until a place asks, then kept past the tab', async () => {
    arrive(1);
    expect(orgWords.of(ORG.id)).toBeNull();
    expect(remote.readOrgWordsNow).not.toHaveBeenCalled();
    remote.readOrgWordsNow.mockResolvedValue({ tag: 'a', words: words('One') });
    await ask();
    expect(remote.readOrgWordsNow.mock.calls).toEqual([
      [{ orgId: ORG.id, slug: ORG.slug }],
    ]);
    expect(orgWords.of(ORG.id)).toEqual(words('One'));
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')[ORG.id].tag).toBe('a');
  });

  it('are asked for once for each read of the catalogue, by the tag held', async () => {
    arrive(1);
    remote.readOrgWordsNow.mockResolvedValue({ tag: 'a', words: words('One') });
    await ask();
    await ask();
    expect(remote.readOrgWordsNow).toHaveBeenCalledTimes(1);

    // These still stand.
    arrive(2);
    remote.readOrgWordsNow.mockResolvedValue({ tag: 'a', words: null });
    await ask();
    expect(remote.readOrgWordsNow).toHaveBeenLastCalledWith({
      orgId: ORG.id,
      slug: ORG.slug,
      have: 'a',
    });
    expect(orgWords.of(ORG.id)).toEqual(words('One'));

    arrive(3);
    remote.readOrgWordsNow.mockResolvedValue({ tag: 'b', words: words('Two') });
    await ask();
    expect(orgWords.of(ORG.id)).toEqual(words('Two'));
    expect(remote.readOrgWordsNow).toHaveBeenCalledTimes(3);
  });

  it('are asked for again by an open page, when the catalogue is read again', async () => {
    arrive(1);
    remote.readOrgWordsNow.mockResolvedValue({ tag: 'a', words: words('One') });
    const seen: (string | undefined)[] = [];
    const stop = $effect.root(() => {
      $effect(() => orgWords.ask(ORG));
      $effect(() => {
        seen.push(orgWords.of(ORG.id)?.lines.p1);
      });
    });
    flushSync();
    await settled();
    flushSync();
    remote.readOrgWordsNow.mockResolvedValue({ tag: 'b', words: words('Two') });
    arrive(2);
    flushSync();
    await settled();
    flushSync();
    stop();
    expect(seen).toEqual([undefined, 'One', 'Two']);
    expect(remote.readOrgWordsNow).toHaveBeenCalledTimes(2);
  });

  it('stay when a read fails, and the next place that draws them asks again', async () => {
    arrive(1);
    remote.readOrgWordsNow.mockResolvedValue({ tag: 'a', words: words('One') });
    await ask();
    arrive(2);
    remote.readOrgWordsNow.mockRejectedValueOnce(new Error('offline'));
    await ask();
    expect(orgWords.of(ORG.id)).toEqual(words('One'));
    await ask();
    expect(remote.readOrgWordsNow).toHaveBeenCalledTimes(3);
  });

  it('are being asked for only while a question is out, answered or failed', async () => {
    arrive(1);
    expect(orgWords.asking(ORG.id)).toBe(false);
    remote.readOrgWordsNow.mockRejectedValueOnce(new Error('offline'));
    orgWords.ask(ORG);
    expect(orgWords.asking(ORG.id)).toBe(true);
    expect(orgWords.asking('another')).toBe(false);
    await settled();
    expect(orgWords.asking(ORG.id)).toBe(false);
    expect(orgWords.of(ORG.id)).toBeNull();

    // Two at once: the first one's end is not the end.
    const ends: ((answer: unknown) => void)[] = [];
    remote.readOrgWordsNow.mockImplementation(
      () => new Promise((done) => ends.push(done))
    );
    orgWords.ask(ORG);
    arrive(2);
    orgWords.ask(ORG);
    await settled();
    ends[0]?.({ tag: 'a', words: words('One') });
    await settled();
    expect(orgWords.asking(ORG.id)).toBe(true);
    ends[1]?.({ tag: 'a', words: null });
    await settled();
    expect(orgWords.asking(ORG.id)).toBe(false);
  });

  it('an open page whose question fails does not ask again by itself', async () => {
    arrive(1);
    remote.readOrgWordsNow.mockRejectedValue(new Error('offline'));
    const seen: boolean[] = [];
    const stop = $effect.root(() => {
      $effect(() => orgWords.ask(ORG));
      $effect(() => {
        seen.push(orgWords.asking(ORG.id));
      });
    });
    for (let i = 0; i < 4; i++) {
      flushSync();
      await settled();
    }
    stop();
    expect(remote.readOrgWordsNow).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([true, false]);
  });

  it('are kept for the visit when the browser refuses to store them', async () => {
    arrive(1);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    remote.readOrgWordsNow.mockResolvedValue({ tag: 'a', words: words('One') });
    await ask();
    expect(orgWords.of(ORG.id)).toEqual(words('One'));
  });

  it('are everyone’s: a sign-out leaves them', async () => {
    arrive(1);
    remote.readOrgWordsNow.mockResolvedValue({ tag: 'a', words: words('One') });
    await ask();
    clearUserScopedState();
    expect(orgWords.of(ORG.id)).toEqual(words('One'));
    expect(localStorage.getItem(KEY)).not.toBeNull();
  });
});
