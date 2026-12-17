/**
 * The browser's copy of each org's sets (Org Home part 10.9,
 * Codex-4mxee.10.9): what Watch, Listen and Read draw from, so a move to them
 * asks the server nothing.
 *
 * FILLED by the frame on arrival (the org layout hands over the sets its
 * server load read) and by a refresh when a version moved. A copy never
 * gives way to an OLDER read (each carries the server time it was read), and
 * a read that failed never replaces a good copy: a failed part keeps what
 * the copy had, so the place keeps drawing. Only a set with no copy at all
 * shows its failure (the kind view's box, with a retry).
 *
 * OUTLASTS THE TAB (owner, 2026-12-16): kept in localStorage, the catalogue
 * under `codex-org-catalogue` (public, so it may stay when someone signs
 * out), the standing under `codex-org-standing` and the activity under
 * `codex-org-activity` (this person's, so both are in the user-scoped
 * inventory and are cleared when someone else signs in:
 * `$lib/client/user-scoped-state`). A browser that refuses storage (a private
 * window) keeps the copy in memory for the visit only.
 *
 * NO TIMERS. Nothing here polls: the frame decides when to ask
 * (`_org/[slug]/+layout.svelte`: on tab return, or on a move once five
 * minutes have passed). Module state, as `following.svelte.ts`: it is only
 * ever written in the browser, so the server's copy of this module stays
 * empty and is never read for a page.
 */
import { browser } from '$app/environment';
import { registerUserScopedReset } from '$lib/client/user-scoped-state';
import type { ForYouRead } from '$lib/for-you/types';
import type { PieceType } from '$lib/kinds/filters';
import { readOrgSetsNow } from '$lib/remote/org-sets.remote';
import {
  type OrgActivity,
  type OrgCatalogue,
  type OrgSetName,
  type OrgSets,
  type OrgStanding,
  type SetPart,
  type SomeSets,
  setOfPart,
} from './sets';

const CATALOGUE_KEY = 'codex-org-catalogue';
const STANDING_KEY = 'codex-org-standing';
/** Your activity here (part 10.10): this person's, user-scoped like the standing. */
const ACTIVITY_KEY = 'codex-org-activity';

interface Held<T> {
  at: number;
  value: T;
}
type Shelf<T> = Record<string, Held<T>>;

function read<T>(
  key: string,
  whole: (value: T) => boolean = () => true
): Shelf<T> {
  if (!browser) return {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (!parsed || typeof parsed !== 'object') return {};
    // A copy kept in an older shape is not held: the frame brings a whole one.
    return Object.fromEntries(
      Object.entries(parsed as Shelf<T>).filter(([, held]) => whole(held.value))
    );
  } catch {
    return {};
  }
}

/*
  Part 10.10 added parts to the catalogue (its portals, and Start here's
  piece, which rides with the kinds) and the standing (the membership). A
  copy now holds each part as it came (the frame streams the parts a place
  does not draw), so a part it lacks is simply not held: a place drawn from
  it waits for it. But a copy kept before 10.10 has kinds WITHOUT Start
  here's pick, and For you would draw Start here unworded: such a copy is
  dropped on arrival, and the frame's parts take its place. So is one from
  before 10.10's standing, which has no membership.
*/
const wholeCatalogue = (value: OrgCatalogue) =>
  !!value && (value.kinds === undefined || value.startHere !== undefined);
const wholeStanding = (value: ForYouRead<OrgStanding>) =>
  !value?.ok || value.value.membership !== undefined;

function write(key: string, shelf: Shelf<unknown>) {
  if (!browser) return;
  try {
    localStorage.setItem(key, JSON.stringify(shelf));
  } catch {
    // Storage refused or full (a private window): the copy lives in memory
    // for this visit, and the next arrival is drawn by the server again.
  }
}

/*
  RAW, never deep (Codex-4mxee.10.10). A place reads every piece of a kind,
  and a deep `$state` answers each of those reads through a proxy that makes
  a signal for every field it is asked for; writing the copy to storage walks
  all of it the same way. The copy is only ever replaced whole, one org's
  set at a time, so a raw value that is reassigned redraws the same places
  and every read is a plain one.
*/
let catalogues = $state.raw<Shelf<OrgCatalogue>>(
  read(CATALOGUE_KEY, wholeCatalogue)
);
let standings = $state.raw<Shelf<ForYouRead<OrgStanding>>>(
  read(STANDING_KEY, wholeStanding)
);
let activities = $state.raw<Shelf<OrgActivity>>(read(ACTIVITY_KEY));
/** The orgs whose last refresh failed, by set: the retry's cue. */
let failures = $state.raw<Record<string, true>>({});
const pending = new Map<string, Promise<boolean>>();

function markFailed(key: string, failed: boolean) {
  if (failed === (failures[key] === true)) return;
  const next = { ...failures };
  if (failed) next[key] = true;
  else delete next[key];
  failures = next;
}

// Someone else signed in: their standing and activity must never be drawn
// from this one's.
registerUserScopedReset(() => {
  standings = {};
  activities = {};
});

/** A part that failed keeps the good one the copy already had. */
const keepGood = <T>(
  next: ForYouRead<T> | undefined,
  prev: ForYouRead<T> | undefined
): ForYouRead<T> | undefined => (next?.ok || !prev?.ok ? (next ?? prev) : prev);

/**
 * One part, from a newer or an older read. A part the copy lacks is taken
 * from either (the frame streams what a place does not draw, and the stream
 * may have been read a moment before the parts it awaited). A part it holds
 * gives way only to a newer read, and never to a failed one.
 */
function partOf<T>(
  next: ForYouRead<T> | undefined,
  prev: ForYouRead<T> | undefined,
  newer: boolean
): ForYouRead<T> | undefined {
  if (next === undefined) return prev;
  if (prev === undefined) return next;
  return newer ? keepGood(next, prev) : prev;
}

/** The parts that are held, and no key for one that is not. */
function held<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, part]) => part !== undefined)
  ) as T;
}

/** A failed kind or topics read keeps the part the copy already had. */
function mergeCatalogue(
  prev: OrgCatalogue | undefined,
  next: OrgCatalogue,
  newer: boolean
): OrgCatalogue {
  if (!prev) return held(next);
  // The kinds and Start here's pick, picked from them, are one part.
  let kinds = prev.kinds;
  let startHere = prev.startHere;
  if (next.kinds && (!prev.kinds || newer)) {
    const merged = { ...next.kinds };
    for (const type of Object.keys(merged) as PieceType[]) {
      if (!merged[type].ok && prev.kinds?.[type]?.ok) {
        merged[type] = prev.kinds[type];
      }
    }
    kinds = merged;
    // With one kind not read, the held pick stands.
    startHere =
      Object.values(next.kinds).every((read) => read.ok) ||
      prev.startHere === undefined
        ? next.startHere
        : prev.startHere;
  }
  return held({
    kinds,
    startHere,
    topics: partOf(next.topics, prev.topics, newer),
    portals: partOf(next.portals, prev.portals, newer),
    people: partOf(next.people, prev.people, newer),
    plans: partOf(next.plans, prev.plans, newer),
    appIcon:
      next.appIcon === undefined || (prev.appIcon !== undefined && !newer)
        ? prev.appIcon
        : next.appIcon,
  });
}

/** Each part of the activity on its own: a failed one keeps the good one held. */
function mergeActivity(
  prev: OrgActivity | undefined,
  next: OrgActivity,
  newer: boolean
): OrgActivity {
  if (!prev) return held(next);
  return held({
    underWay: partOf(next.underWay, prev.underWay, newer),
    yours: partOf(next.yours, prev.yours, newer),
    since: partOf(next.since, prev.since, newer),
    courses: partOf(next.courses, prev.courses, newer),
  });
}

function takeCatalogue(orgId: string, at: number, next: OrgCatalogue) {
  const kept = catalogues[orgId];
  const newer = !kept || kept.at <= at;
  catalogues = {
    ...catalogues,
    [orgId]: {
      at: newer ? at : kept.at,
      value: mergeCatalogue(kept?.value, next, newer),
    },
  };
  write(CATALOGUE_KEY, catalogues);
}

function takeStanding(
  orgId: string,
  at: number,
  next: ForYouRead<OrgStanding>
) {
  const held = standings[orgId];
  if (held && held.at > at) return;
  // A failed read keeps a good copy: a card must never guess.
  if (!next.ok && held?.value.ok) return;
  standings = { ...standings, [orgId]: { at, value: next } };
  write(STANDING_KEY, standings);
}

function takeActivity(orgId: string, at: number, next: OrgActivity) {
  const kept = activities[orgId];
  const newer = !kept || kept.at <= at;
  activities = {
    ...activities,
    [orgId]: {
      at: newer ? at : kept.at,
      value: mergeActivity(kept?.value, next, newer),
    },
  };
  write(ACTIVITY_KEY, activities);
}

/** Whether a read of this set came back whole enough to stop offering a retry. */
function readable(part: OrgSetName, sets: SomeSets): boolean {
  if (part === 'catalogue') {
    const kinds = sets.catalogue?.kinds;
    return !!kinds && Object.values(kinds).every((k) => k.ok);
  }
  if (part === 'standing') return !!sets.standing?.ok;
  return (
    !!sets.activity && Object.values(sets.activity).every((read) => read.ok)
  );
}

/** What the browser holds for an org: each set when held, each in part or whole. */
export type HeldSets = Partial<
  Pick<OrgSets, 'catalogue' | 'standing' | 'activity'>
>;

const failureKey = (orgId: string, part: OrgSetName) => `${orgId}:${part}`;
const SHELVES = {
  catalogue: () => catalogues,
  standing: () => standings,
  activity: () => activities,
} as const;

export const orgCopy = {
  /**
   * The sets this browser holds for the org, or null with none held. A set
   * may be held in part (`holds`). Reactive: a place reading it inside
   * `$derived` redraws in place when a refresh lands.
   */
  sets(orgId: string): HeldSets | null {
    const catalogue = catalogues[orgId]?.value;
    const standing = standings[orgId]?.value;
    const activity = activities[orgId]?.value;
    if (!catalogue && !standing && !activity) return null;
    // A set not held is absent, never a failure: the place then waits for
    // the frame's, as on a first visit.
    return { catalogue, standing, activity };
  },

  /** Whether the browser holds any of this set for the org (a refresh then reads it again). */
  has(orgId: string, set: OrgSetName): boolean {
    return SHELVES[set]()[orgId] !== undefined;
  },

  /** Whether the browser holds this part of a set for the org: a place drawn from it waits for none. */
  holds(orgId: string, part: SetPart): boolean {
    if (part === 'standing') return standings[orgId] !== undefined;
    const value = (
      setOfPart(part) === 'catalogue'
        ? catalogues[orgId]?.value
        : activities[orgId]?.value
    ) as Record<string, unknown> | undefined;
    return value?.[part] !== undefined;
  },

  /** Whether the last refresh of this set failed (the retry's cue). */
  failed(orgId: string, part: OrgSetName): boolean {
    return failures[failureKey(orgId, part)] === true;
  },

  /** Take sets the server read (the frame's, or a refresh's), unless the copy is newer. */
  take(sets: SomeSets): void {
    if (!browser) return;
    if (sets.catalogue) takeCatalogue(sets.orgId, sets.at, sets.catalogue);
    if (sets.standing) takeStanding(sets.orgId, sets.at, sets.standing);
    if (sets.activity) takeActivity(sets.orgId, sets.at, sets.activity);
  },

  /**
   * Read the named sets again. Resolves true when every set came back
   * readable; on a failure the copy is kept and the set marked failed, so a
   * place with no copy can offer a retry. One read at a time per org and set.
   */
  refresh(
    org: { id: string; slug: string },
    parts: readonly OrgSetName[]
  ): Promise<boolean> {
    if (!browser) return Promise.resolve(false);
    const key = `${org.id}:${[...parts].sort().join(',')}`;
    const held = pending.get(key);
    if (held) return held;
    const sent = readOrgSetsNow({
      orgId: org.id,
      slug: org.slug,
      parts: [...parts],
    })
      .then((sets) => {
        orgCopy.take(sets);
        let ok = true;
        for (const part of parts) {
          const whole = readable(part, sets);
          markFailed(failureKey(org.id, part), !whole);
          if (!whole) ok = false;
        }
        return ok;
      })
      .catch(() => {
        // Offline, or the server is down: the copy stays as it was.
        for (const part of parts) markFailed(failureKey(org.id, part), true);
        return false;
      })
      .finally(() => pending.delete(key));
    pending.set(key, sent);
    return sent;
  },
};

/** Test seam: forget every copy, in memory and in storage. */
export function _resetOrgCopyForTest(): void {
  catalogues = {};
  standings = {};
  activities = {};
  failures = {};
  pending.clear();
  if (browser) {
    localStorage.removeItem(CATALOGUE_KEY);
    localStorage.removeItem(STANDING_KEY);
    localStorage.removeItem(ACTIVITY_KEY);
  }
}
