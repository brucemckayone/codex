/**
 * The browser's copy of the org's sets (Codex-4mxee.10.9): it outlasts the
 * tab, never gives way to an older read or to a failed one, keeps a refused
 * store in memory for the visit, and forgets your standing (never the public
 * catalogue) when someone else signs in.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true, dev: false }));
const remote = vi.hoisted(() => ({ readOrgSetsNow: vi.fn() }));
vi.mock('$lib/remote/org-sets.remote', () => remote);

import { clearUserScopedState } from '$lib/client/user-scoped-state';
import type { Piece } from '$lib/kinds/filters';
import { _resetOrgCopyForTest, orgCopy } from './org-copy.svelte';
import type { OrgCatalogue, OrgSets } from './sets';

const ORG = { id: 'org-1', slug: 'bones' };

const piece = (id: string): Piece => ({
  id,
  slug: id,
  title: id,
  contentType: 'video',
  thumbnail: null,
  durationSeconds: 60,
  publishedAt: null,
  featured: false,
  categorySlugs: [],
  organizationSlug: 'bones',
  creator: { id: 'c', name: null },
});

function catalogue(ids: string[], videoOk = true): OrgCatalogue {
  const none = { ok: true as const, pieces: [], total: 0, capped: false };
  return {
    kinds: {
      video: videoOk
        ? { ok: true, pieces: ids.map(piece), total: ids.length, capped: false }
        : { ok: false },
      audio: none,
      written: none,
    },
    topics: { ok: true, value: [] },
  };
}
const standing = (following: boolean) => ({
  ok: true as const,
  value: { team: false, tierId: null, following, bought: [] },
});
const sets = (
  at: number,
  ids: string[],
  over: Partial<OrgSets> = {}
): OrgSets => ({
  orgId: ORG.id,
  at,
  catalogue: catalogue(ids),
  standing: standing(true),
  ...over,
});
const videoIds = () => {
  const video = orgCopy.sets(ORG.id)?.catalogue.kinds.video;
  return video?.ok ? video.pieces.map((p) => p.id) : null;
};

beforeEach(() => {
  _resetOrgCopyForTest();
  remote.readOrgSetsNow.mockReset();
  vi.restoreAllMocks();
});

describe('taking sets', () => {
  it('holds nothing until the frame brings the sets, then keeps them in storage', () => {
    expect(orgCopy.sets(ORG.id)).toBeNull();
    orgCopy.take(sets(10, ['a']));
    expect(videoIds()).toEqual(['a']);
    expect(
      JSON.parse(localStorage.getItem('codex-org-catalogue') ?? '{}')[ORG.id].at
    ).toBe(10);
    expect(
      JSON.parse(localStorage.getItem('codex-org-standing') ?? '{}')[ORG.id]
        .value
    ).toEqual(standing(true));
  });

  it('never gives way to an older read', () => {
    orgCopy.take(sets(20, ['new']));
    orgCopy.take(sets(10, ['old']));
    expect(videoIds()).toEqual(['new']);
  });

  it('keeps a good kind and a good standing when a newer read of them failed', () => {
    orgCopy.take(sets(10, ['a']));
    orgCopy.take({
      ...sets(20, []),
      catalogue: catalogue([], false),
      standing: { ok: false },
    });
    expect(videoIds()).toEqual(['a']);
    expect(orgCopy.sets(ORG.id)?.standing).toEqual(standing(true));
  });

  it('keeps the copy in memory for the visit when storage is refused (a private window)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    orgCopy.take(sets(10, ['a']));
    expect(videoIds()).toEqual(['a']);
  });
});

describe('reading the copy (Codex-4mxee.10.10)', () => {
  it('hands a place the values it took, never a proxy per field', () => {
    const taken = sets(1, ['a', 'b']);
    orgCopy.take(taken);
    const held = orgCopy.sets(ORG.id);
    // The same objects: a place's reads of every piece are plain reads, and
    // nothing walks the copy field by field to keep it.
    expect(held?.catalogue.kinds.video).toBe(taken.catalogue.kinds.video);
    expect(held?.standing).toBe(taken.standing);
  });
});

// The frame brings the parts a place draws first and streams the rest (part
// 10.10's follow-up): the copy holds each part as it comes.
describe('parts as they come', () => {
  const topics = (slug: string) => ({
    ok: true as const,
    value: [{ id: slug, name: slug, slug }] as never,
  });

  it('holds each part it took, and the stream fills the parts the first answer left out', () => {
    orgCopy.take({ orgId: ORG.id, at: 2, catalogue: { topics: topics('a') } });
    expect(orgCopy.holds(ORG.id, 'topics')).toBe(true);
    expect(orgCopy.holds(ORG.id, 'kinds')).toBe(false);
    expect(orgCopy.holds(ORG.id, 'portals')).toBe(false);

    // The stream's read began a moment earlier: it still fills what the
    // copy lacks, and never replaces a part it holds.
    const { kinds } = catalogue(['v']);
    orgCopy.take({
      orgId: ORG.id,
      at: 1,
      catalogue: {
        kinds,
        startHere: null,
        portals: { ok: true, value: [] },
        topics: topics('old'),
      },
    });
    expect(orgCopy.holds(ORG.id, 'kinds')).toBe(true);
    expect(orgCopy.holds(ORG.id, 'portals')).toBe(true);
    expect(videoIds()).toEqual(['v']);
    expect(orgCopy.sets(ORG.id)?.catalogue?.topics).toEqual(topics('a'));

    // A newer read of a part replaces it.
    orgCopy.take({ orgId: ORG.id, at: 3, catalogue: { topics: topics('b') } });
    expect(orgCopy.sets(ORG.id)?.catalogue?.topics).toEqual(topics('b'));
    expect(videoIds()).toEqual(['v']);
  });

  it('your activity too: the library’s portals first, the rest when they land', () => {
    const courses = { ok: true as const, value: [] };
    orgCopy.take({ orgId: ORG.id, at: 1, activity: { courses } });
    expect(orgCopy.holds(ORG.id, 'courses')).toBe(true);
    expect(orgCopy.holds(ORG.id, 'since')).toBe(false);
    orgCopy.take({
      orgId: ORG.id,
      at: 2,
      activity: {
        since: { ok: true, value: { from: '2026-12-01', first: false } },
      },
    });
    expect(orgCopy.holds(ORG.id, 'since')).toBe(true);
    expect(orgCopy.sets(ORG.id)?.activity?.courses).toEqual(courses);
  });
});

describe('your portals’ stages', () => {
  const portal = (over: object) =>
    ({ courseId: 'c1', path: null, ...over }) as never;
  const take = (at: number, over: object) =>
    orgCopy.take({
      orgId: ORG.id,
      at,
      activity: { yours: { ok: true, value: [portal(over)] } },
    });
  const held = () => {
    const yours = orgCopy.sets(ORG.id)?.activity?.yours;
    return yours?.ok ? yours.value[0] : null;
  };
  const path = { stages: [], done: 1, total: 4, minutesLeft: null, next: null };

  it('keeps the good ones when a newer read of them failed', () => {
    take(1, { path, percent: 25 });
    take(2, { path: null, noPath: 'failed', percent: 50 });
    expect(held()).toEqual({ courseId: 'c1', path, percent: 50 });
  });

  it('lets them go when the portal no longer opens', () => {
    take(1, { path });
    take(2, { path: null, noPath: 'closed' });
    expect(held()).toEqual({ courseId: 'c1', path: null, noPath: 'closed' });
  });
});

describe('a copy kept in 10.9’s shape (Codex-4mxee.10.10)', () => {
  it('is not held: a place drawn from its new parts never reads one as none', async () => {
    const old = { catalogue: catalogue(['a']), standing: standing(true) };
    localStorage.setItem(
      'codex-org-catalogue',
      JSON.stringify({ [ORG.id]: { at: 1, value: old.catalogue } })
    );
    localStorage.setItem(
      'codex-org-standing',
      JSON.stringify({ [ORG.id]: { at: 1, value: old.standing } })
    );
    vi.resetModules();
    const fresh = await import('./org-copy.svelte');
    expect(fresh.orgCopy.has(ORG.id, 'catalogue')).toBe(false);
    expect(fresh.orgCopy.has(ORG.id, 'standing')).toBe(false);

    // With its portals but not Start here's piece (For you, later in this
    // part), it is still not held: For you would draw Start here unworded.
    const keep = (value: unknown) =>
      localStorage.setItem(
        'codex-org-catalogue',
        JSON.stringify({ [ORG.id]: { at: 1, value } })
      );
    const portals = { ok: true, value: [] };
    keep({ ...old.catalogue, portals });
    vi.resetModules();
    const half = await import('./org-copy.svelte');
    expect(half.orgCopy.has(ORG.id, 'catalogue')).toBe(false);

    // One kept by this part is held (no piece open to all is a null pick).
    keep({ ...old.catalogue, portals, startHere: null });
    vi.resetModules();
    const kept = await import('./org-copy.svelte');
    expect(kept.orgCopy.has(ORG.id, 'catalogue')).toBe(true);
  });
});

describe('a refresh', () => {
  it('reads only the set asked for, and draws it in place', async () => {
    orgCopy.take(sets(10, ['a']));
    remote.readOrgSetsNow.mockResolvedValue({
      orgId: ORG.id,
      at: 30,
      catalogue: catalogue(['a', 'b']),
    });
    expect(await orgCopy.refresh(ORG, ['catalogue'])).toBe(true);
    expect(remote.readOrgSetsNow).toHaveBeenCalledWith({
      orgId: ORG.id,
      slug: ORG.slug,
      parts: ['catalogue'],
    });
    expect(videoIds()).toEqual(['a', 'b']);
    expect(orgCopy.failed(ORG.id, 'catalogue')).toBe(false);
  });

  it('offline: keeps the copy and marks the set for a retry', async () => {
    orgCopy.take(sets(10, ['a']));
    remote.readOrgSetsNow.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await orgCopy.refresh(ORG, ['catalogue', 'standing'])).toBe(false);
    expect(videoIds()).toEqual(['a']);
    expect(orgCopy.failed(ORG.id, 'catalogue')).toBe(true);
    expect(orgCopy.failed(ORG.id, 'standing')).toBe(true);
  });

  it('asks once while a read of the same sets is in flight', async () => {
    let answer: (v: unknown) => void = () => {};
    remote.readOrgSetsNow.mockReturnValue(
      new Promise((r) => {
        answer = r;
      })
    );
    const one = orgCopy.refresh(ORG, ['catalogue']);
    const two = orgCopy.refresh(ORG, ['catalogue']);
    answer({ orgId: ORG.id, at: 5, catalogue: catalogue(['a']) });
    await Promise.all([one, two]);
    expect(remote.readOrgSetsNow).toHaveBeenCalledTimes(1);
  });
});

describe('someone else signs in', () => {
  it('forgets the standing and the activity, in memory and in storage, and keeps the public catalogue', () => {
    orgCopy.take({
      ...sets(10, ['a']),
      activity: {
        underWay: { ok: true, value: { items: [], total: 0 } },
        yours: { ok: true, value: [] },
        since: { ok: true, value: { from: '2026-12-01', first: false } },
        courses: { ok: true, value: [] },
      },
    });
    expect(orgCopy.has(ORG.id, 'activity')).toBe(true);
    clearUserScopedState();
    expect(localStorage.getItem('codex-org-standing')).toBeNull();
    expect(localStorage.getItem('codex-org-activity')).toBeNull();
    expect(orgCopy.has(ORG.id, 'activity')).toBe(false);
    // Not held: the next place waits for the frame's, never reading it as a failure.
    expect(orgCopy.sets(ORG.id)?.standing).toBeUndefined();
    expect(orgCopy.has(ORG.id, 'standing')).toBe(false);
    expect(videoIds()).toEqual(['a']);
  });
});
