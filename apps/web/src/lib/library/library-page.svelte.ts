/**
 * Your library, everything that page does that is not drawing. Today's page
 * (OrgLibraryView) and a look of its own draw over the same one, so what is
 * yours, what could not be read and where you are never differ between them.
 *
 * It holds:
 *  - the stores: what you started, bought, finished and saved, drawn from
 *    this device at once, and read again only when that is needed;
 *  - your portals and the topics' names, from the org's sets;
 *  - three answers for each part: read, not read, still being read;
 *  - the part and the filters, which live in the address;
 *  - Try again, and Clear your history.
 *
 * It does not hold words, focus or what opens over the page: those are the
 * page's. The rules themselves are `./parts`, with no state.
 *
 * Call it while the page's component is being made: it follows its life.
 */
import type { SavedItem } from '@codex/access';
import { onMount } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import {
  clearHistory,
  type LibraryItem,
  libraryCollection,
  loadLibraryFromServer,
  useLiveQuery,
} from '$lib/collections';
import { libraryNeedsRead } from '$lib/collections/library';
import {
  libraryLacksAPlay,
  syncProgressToServer,
} from '$lib/collections/progress';
import { loadSavedFromServer, savedCollection } from '$lib/collections/saved';
import { type FrameSets, placeSets } from '$lib/org-copy/place-sets';
import { libraryPageOf } from '$lib/org-copy/views/library';
import { buildContentUrl, buildJourneyUrl } from '$lib/utils/subdomain';
import {
  everyOf,
  LIB_PARTS,
  type LibFilters,
  type LibPart,
  type LibParts,
  type LibSource,
  libHas,
  libHref,
  libraryParts,
  readLibFilters,
  readLibPart,
} from './parts';

/** The page as its load opened it. */
export interface LibraryOpened {
  data: FrameSets & { org: { id: string; slug: string; name: string } };
}

export interface LibraryWays {
  /** How the parts are worked out from what is held. Without it, `libraryParts`. */
  partsOf?: (source: LibSource) => LibParts;
}

/** What is known of a part: it is being read, it was read, or it could not be. */
export type LibRead = 'loading' | 'ok' | 'failed';

export type LibraryPage = ReturnType<typeof createLibraryPage>;

/** @param opened - The page's props, whole: taken apart they stop following the load. */
export function createLibraryPage(
  opened: LibraryOpened,
  { partsOf = libraryParts }: LibraryWays = {}
) {
  const orgId = $derived(opened.data.org.id);
  // Your portals and the topics' names, from the org's sets.
  const fromSets = $derived(
    libraryPageOf(placeSets(opened.data.org, opened.data))
  );

  // ── The stores: drawn from this device at once, refreshed on mount ──────
  const libraryQuery = useLiveQuery(
    (q) => q.from({ item: libraryCollection }),
    undefined,
    {
      ssrData: [] as LibraryItem[],
    }
  );
  const savedQuery = useLiveQuery(
    (q) => q.from({ saved: savedCollection }),
    undefined,
    {
      ssrData: [] as SavedItem[],
    }
  );
  const items = $derived((libraryQuery.data ?? []) as LibraryItem[]);
  const saved = $derived((savedQuery.data ?? []) as SavedItem[]);

  let libraryRead = $state<LibRead>('loading');
  let savedRead = $state<LibRead>('loading');

  /**
   * Read what is not yet read (on mount: the library only when its store
   * cannot be trusted yet, and Saved; a failed one, on Try again).
   */
  async function readStores() {
    // A free piece played for the first time: only the server can make its
    // row, so what is on its way there arrives before the library is asked.
    const lacks = libraryLacksAPlay();
    if (libraryRead === 'loading' && !lacks && !libraryNeedsRead())
      libraryRead = 'ok';
    const library = libraryRead !== 'ok';
    const save = savedRead !== 'ok';
    if (library) libraryRead = 'loading';
    if (save) savedRead = 'loading';
    const [libraryOk, savedOk] = await Promise.all([
      library ? readLibrary(lacks) : Promise.resolve(true),
      save ? loadSavedFromServer() : Promise.resolve(true),
    ]);
    libraryRead = libraryOk ? 'ok' : 'failed';
    savedRead = savedOk ? 'ok' : 'failed';
  }

  async function readLibrary(afterSending: boolean): Promise<boolean> {
    if (afterSending) await syncProgressToServer();
    return loadLibraryFromServer();
  }

  onMount(() => {
    void readStores();
  });

  // ── The parts ────────────────────────────────────────────────────────────
  const parts = $derived(
    partsOf({
      orgId,
      items,
      saved,
      portals: fromSets.portals.ok ? fromSets.portals.value : [],
      links: {
        content: (content) => buildContentUrl(page.url, content),
        portal: (course) =>
          buildJourneyUrl(page.url, course, { surface: 'dashboard' }),
      },
    })
  );

  const here = (
    list: readonly { content: { organizationId: string | null } }[]
  ) => list.some((row) => row.content.organizationId === orgId);

  /** A part is known once its read is in, or this device already holds some of it. */
  const readOf = (part: LibPart): LibRead =>
    part === 'portals'
      ? fromSets.portals.ok
        ? 'ok'
        : 'failed'
      : part === 'saved'
        ? savedRead === 'ok' || here(saved)
          ? 'ok'
          : savedRead
        : libraryRead === 'ok' || here(items)
          ? 'ok'
          : libraryRead;
  const reads = $derived(
    new Map(LIB_PARTS.map((part) => [part, readOf(part)]))
  );
  const known = $derived(
    new Set(LIB_PARTS.filter((part) => reads.get(part) === 'ok'))
  );
  const waiting = $derived(
    LIB_PARTS.filter((part) => reads.get(part) === 'loading')
  );
  const failed = $derived(
    LIB_PARTS.filter((part) => reads.get(part) === 'failed')
  );

  // ── Where you are: a part, and the filters (both in the URL) ────────────
  const part = $derived(readLibPart(page.url.searchParams));
  const filters = $derived(readLibFilters(page.url.searchParams));
  const has = $derived(libHas(parts));
  const every = $derived(everyOf(parts));

  const topicNames = $derived(
    new Map(fromSets.topics.map((t) => [t.slug, t.name]))
  );
  const topicOrder = $derived(fromSets.topics.map((t) => t.slug));

  function setFilters(next: LibFilters) {
    void goto(libHref(page.url, { filters: next }), {
      replaceState: true,
      noScroll: true,
      keepFocus: true,
    });
  }

  async function retry() {
    if (failed.includes('portals')) {
      await goto(page.url, {
        invalidateAll: true,
        replaceState: true,
        noScroll: true,
        keepFocus: true,
      });
    }
    if (failed.some((p) => p !== 'portals')) await readStores();
  }

  // ── Clear your history ───────────────────────────────────────────────────
  let clearing = $state(false);
  let clearFailed = $state(false);

  /** Clear it. The rows go at once; `gone` runs then, with the button they pressed. */
  async function clearYourHistory(gone?: () => void) {
    if (clearing) return;
    clearing = true;
    clearFailed = false;
    // The store is stamped before the write leaves, so the rows, and this
    // button, go at once: the heading keeps the place, never the body.
    const done = clearHistory(orgId);
    gone?.();
    const ok = await done;
    clearing = false;
    clearFailed = !ok;
  }

  return {
    /** The rows behind the parts, for what a line can do with one. */
    get items() {
      return items;
    },
    get saved() {
      return saved;
    },
    get portals() {
      return fromSets.portals;
    },
    get parts() {
      return parts;
    },
    get reads() {
      return reads;
    },
    get known() {
      return known;
    },
    get waiting() {
      return waiting;
    },
    get failed() {
      return failed;
    },
    /** The part they are on; null on the whole library. */
    get part() {
      return part;
    },
    get filters() {
      return filters;
    },
    /** Six things or more: it has its filters. */
    get has() {
      return has;
    },
    /** Everything that is theirs, once. */
    get every() {
      return every;
    },
    /** The curator's order. */
    get topicOrder() {
      return topicOrder;
    },
    topicName: (slug: string): string | null => topicNames.get(slug) ?? null,
    partHref: (to: LibPart | null) => libHref(page.url, { part: to }),
    setFilters,
    retry,
    get clearing() {
      return clearing;
    },
    get clearFailed() {
      return clearFailed;
    },
    clearYourHistory,
  };
}
