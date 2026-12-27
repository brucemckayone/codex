/**
 * The browser's copy of the words that New and Search draw (`./words`), for
 * the places that draw them and no others: nothing brings them on arrival.
 *
 *   const words = $derived(orgWords.of(org.id));
 *   $effect(() => orgWords.ask(org));
 *
 * `ask` sends one small question each time the catalogue was read again (an
 * arrival, or a piece or a portal that changed), with the tag of the words
 * held: the answer is the new ones, or that these still stand. It reads the
 * catalogue's time, so the effect runs again by itself.
 *
 * NEVER WAITED FOR. Null until they are here, and a failed read keeps the ones
 * held: a card has a line or it has none, and Search finds by the names it
 * has. So null is not "on its way": only `asking` says that. Public, so a
 * sign-out leaves them, as it does the catalogue.
 */
import { untrack } from 'svelte';
import { browser } from '$app/environment';
import { readOrgWordsNow } from '$lib/remote/org-sets.remote';
import { orgCopy } from './org-copy.svelte';
import type { OrgWords } from './words';

const KEY = 'codex-org-words';

interface Held {
  tag: string | null;
  words: OrgWords;
}

function stored(): Record<string, Held> {
  if (!browser) return {};
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return Object.fromEntries(
      Object.entries((kept ?? {}) as Record<string, Held>).filter(
        ([, held]) => held?.words?.lines && held.words.portals
      )
    );
  } catch {
    return {};
  }
}

let shelf = $state.raw<Record<string, Held>>(stored());
/** The catalogue's time each space's words were last asked for under. */
const askedAt = new Map<string, number>();
/** How many questions are out for each space. */
let out = $state.raw<Record<string, number>>({});

/** Untracked: an effect that asks does not come to depend on its own question. */
function count(orgId: string, by: 1 | -1) {
  untrack(() => {
    out = { ...out, [orgId]: Math.max(0, (out[orgId] ?? 0) + by) };
  });
}

function keep(orgId: string, held: Held) {
  shelf = { ...shelf, [orgId]: held };
  try {
    localStorage.setItem(KEY, JSON.stringify(shelf));
  } catch {
    // Storage refused or full: they are kept for this visit.
  }
}

async function read(org: { id: string; slug: string }): Promise<void> {
  const held = shelf[org.id];
  const { tag, words } = await readOrgWordsNow({
    orgId: org.id,
    slug: org.slug,
    ...(held?.tag ? { have: held.tag } : {}),
  });
  if (words) keep(org.id, { tag, words });
}

export const orgWords = {
  /** The space's words, or null while there are none. Reactive. */
  of(orgId: string): OrgWords | null {
    return shelf[orgId]?.words ?? null;
  },

  /**
   * A question for them is out: not answered yet, and not failed. Reactive, so
   * read it apart from the effect that asks: that one would run again as the
   * question ends.
   */
  asking(orgId: string): boolean {
    return (out[orgId] ?? 0) > 0;
  },

  /** Ask for them, if not asked since the catalogue was last read. For an effect. */
  ask(org: { id: string; slug: string }): void {
    if (!browser) return;
    const { id, slug } = org;
    const at = orgCopy.readAt(id);
    if ((askedAt.get(id) ?? -1) >= at) return;
    askedAt.set(id, at);
    count(id, 1);
    // Not in this breath: a command counts itself in state as it is sent.
    void Promise.resolve()
      .then(() => read({ id, slug }))
      .catch(() => {
        // Offline, or the server is down: the next place that draws them asks.
        if (askedAt.get(id) === at) askedAt.delete(id);
      })
      .finally(() => count(id, -1));
  },
};

/** Test seam: forget every copy, in memory and in storage. */
export function _resetOrgWordsForTest(): void {
  shelf = {};
  out = {};
  askedAt.clear();
  if (browser) localStorage.removeItem(KEY);
}
