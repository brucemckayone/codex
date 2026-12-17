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
 * out) and the standing under `codex-org-standing` (this person's, so it is
 * in the user-scoped inventory and is cleared when someone else signs in:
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
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { PieceType } from '$lib/kinds/filters';
import { readOrgSetsNow } from '$lib/remote/org-sets.remote';
import type { OrgCatalogue, OrgSetName, OrgSets } from './sets';

const CATALOGUE_KEY = 'codex-org-catalogue';
const STANDING_KEY = 'codex-org-standing';

interface Held<T> {
  at: number;
  value: T;
}
type Shelf<T> = Record<string, Held<T>>;

function read<T>(key: string): Shelf<T> {
  if (!browser) return {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Shelf<T>) : {};
  } catch {
    return {};
  }
}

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
let catalogues = $state.raw<Shelf<OrgCatalogue>>(read(CATALOGUE_KEY));
let standings = $state.raw<Shelf<ForYouRead<ForYouAccess>>>(read(STANDING_KEY));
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

// Someone else signed in: their standing must never be drawn from this one's.
registerUserScopedReset(() => {
  standings = {};
});

/** A failed kind or topics read keeps the part the copy already had. */
function mergeCatalogue(
  prev: OrgCatalogue | undefined,
  next: OrgCatalogue
): OrgCatalogue {
  if (!prev) return next;
  const kinds = { ...next.kinds };
  for (const type of Object.keys(kinds) as PieceType[]) {
    if (!kinds[type].ok && prev.kinds[type]?.ok) kinds[type] = prev.kinds[type];
  }
  return {
    kinds,
    topics: next.topics.ok || !prev.topics.ok ? next.topics : prev.topics,
  };
}

function takeCatalogue(orgId: string, at: number, next: OrgCatalogue) {
  const held = catalogues[orgId];
  if (held && held.at > at) return;
  catalogues = {
    ...catalogues,
    [orgId]: { at, value: mergeCatalogue(held?.value, next) },
  };
  write(CATALOGUE_KEY, catalogues);
}

function takeStanding(
  orgId: string,
  at: number,
  next: ForYouRead<ForYouAccess>
) {
  const held = standings[orgId];
  if (held && held.at > at) return;
  // A failed read keeps a good copy: a card must never guess.
  if (!next.ok && held?.value.ok) return;
  standings = { ...standings, [orgId]: { at, value: next } };
  write(STANDING_KEY, standings);
}

const failureKey = (orgId: string, part: OrgSetName) => `${orgId}:${part}`;

export const orgCopy = {
  /**
   * The sets this browser holds for the org, or null with no catalogue yet.
   * Reactive: a place reading it inside `$derived` redraws in place when a
   * refresh lands.
   */
  sets(orgId: string): Pick<OrgSets, 'catalogue' | 'standing'> | null {
    const catalogue = catalogues[orgId]?.value;
    if (!catalogue) return null;
    return { catalogue, standing: standings[orgId]?.value ?? { ok: false } };
  },

  /** Whether the browser holds this set for the org. */
  has(orgId: string, part: OrgSetName): boolean {
    return (part === 'catalogue' ? catalogues : standings)[orgId] !== undefined;
  },

  /** Whether the last refresh of this set failed (the retry's cue). */
  failed(orgId: string, part: OrgSetName): boolean {
    return failures[failureKey(orgId, part)] === true;
  },

  /** Take sets the server read (the frame's, or a refresh's), unless the copy is newer. */
  take(sets: Partial<OrgSets> & Pick<OrgSets, 'orgId' | 'at'>): void {
    if (!browser) return;
    if (sets.catalogue) takeCatalogue(sets.orgId, sets.at, sets.catalogue);
    if (sets.standing) takeStanding(sets.orgId, sets.at, sets.standing);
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
          const read = part === 'catalogue' ? sets.catalogue : sets.standing;
          const readable =
            part === 'catalogue'
              ? !!read &&
                Object.values((read as OrgCatalogue).kinds).every((k) => k.ok)
              : !!read && (read as ForYouRead<ForYouAccess>).ok;
          markFailed(failureKey(org.id, part), !readable);
          if (!readable) ok = false;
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
  failures = {};
  pending.clear();
  if (browser) {
    localStorage.removeItem(CATALOGUE_KEY);
    localStorage.removeItem(STANDING_KEY);
  }
}
