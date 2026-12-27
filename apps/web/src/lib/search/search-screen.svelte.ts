/**
 * What the search screen does, apart from how it is drawn (Org Home epic 7,
 * Codex-4mxee.7.1): opening out of its button and going back into it, the
 * focus and the keys, where it looks, its two reads and their retries, the
 * recent searches this browser keeps, and how Back finds it as it was.
 *
 * `components/search/SearchScreen.svelte` draws it; an org's look (`$lib/look`)
 * draws it its own way. What is said and how it is arranged is `./screen`'s.
 *
 * Call `createSearch` while the screen's component is made: it holds effects
 * and hears navigations. What it hands out is read where it is used
 * (`search.q`), never taken apart: taken apart, it would not follow.
 */
import {
  gateSearchQuery,
  isSearchQueryBelowFloor,
} from '@codex/validation/pure';
import { tick, untrack } from 'svelte';
import { MediaQuery } from 'svelte/reactivity';
import { afterNavigate } from '$app/navigation';
import { page } from '$app/state';
import { libraryCollection } from '$lib/collections';
import { savedCollection } from '$lib/collections/saved';
import { coverFrame } from '$lib/components/layout/cover-frame';
import type { SearchMotion } from '$lib/components/search/search-motion';
import {
  type EarlyPress,
  opensSearch,
  SEARCH_BUTTONS,
  SEARCH_EVERYTHING,
  shownSearchButton,
} from '$lib/components/search/search-open';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import { reducedMotion } from '$lib/motion/view-transition';
import { logger } from '$lib/observability';
import { getSearchStart, searchOrg } from '$lib/remote/search.remote';
import type { SearchRead, SearchStart } from '$lib/server/search';
import { buildContentUrl, buildJourneyUrl } from '$lib/utils/subdomain';
import * as m from '$paraglide/messages';
import {
  arrangeResults,
  carriedScope,
  GROUP_CAP,
  LIST_PAGE,
  NO_SCOPE,
  nameFound,
  pieceHit,
  placeholderOf,
  placeOf,
  portalHit,
  RECENT_SEARCHES_KEY,
  type RecentSearch,
  rankHits,
  readRecentSearches,
  rememberSearch,
  type ScopeContext,
  type ScopeFacet,
  type ScopeNames,
  type SearchHit,
  type SearchKind,
  type SearchScope,
  scopeChips,
  scopeCount,
  scopeLabel,
  scopeOn,
  wordsOf,
} from './screen';

/** What the screen's component hands over. */
export interface SearchOf {
  /** Shown or not: the frame's own, which this may change. */
  open: boolean;
  readonly org: { id: string; slug: string; name: string };
  /** A look's own way out of the button and back into it; else the screen's. */
  readonly motion: SearchMotion | undefined;
  /**
   * Drawn open, its press made before its code was in (`SearchScreenHost`):
   * that press, which this never saw.
   */
  readonly early: EarlyPress | null;
  /** A result or a topic is about to open its page: the step stays under it. */
  onleave(): void;
  /**
   * A look's own finding, among what this browser holds and what the server
   * found: then it answers from the first letter, and at once. Without it, the
   * server's answer is ranked as it comes.
   */
  readonly find?: SearchFind;
  /** What such a finding looks in is still on its way: nothing found yet is not nothing. */
  readonly asking?: () => boolean;
  /**
   * A look's own words to begin with, when no button was pressed and nothing
   * is kept: those in the address the page was opened at.
   */
  begins?(): { words: string; scope: SearchScope } | null;
  /** For somebody who has not joined: the server asks nobody what they hold. */
  readonly visitor?: boolean;
  /** What opens things to them, read another way: for somebody who has not joined, as if they had. */
  readonly accessAs?: (
    access: ForYouRead<ForYouAccess>
  ) => ForYouRead<ForYouAccess>;
  /** A look's own words for where it looks ("in Reads"), said in the count and beside a recent search. */
  readonly label?: (scope: SearchScope) => string;
}

export type SearchFind = (asked: {
  /** The words, folded; none for a pick with no words. */
  tokens: readonly string[];
  server: readonly SearchHit[];
  place: SearchKind | null;
}) => {
  hits: SearchHit[];
  /** The words that found them, to be marked. */
  tokens: readonly string[];
  /** What was typed was read as other words: those. */
  as: string | null;
};

export type Search = ReturnType<typeof createSearch>;

export function createSearch(of: SearchOf) {
  // ── What the screen holds ────────────────────────────────────────────
  let q = $state('');
  let scope = $state<SearchScope>({ ...NO_SCOPE });
  /** The kind of the place you came from: it wins a tie. */
  let place = $state<SearchKind | null>(null);
  /** A pick with no words (a maker, a filter): its things are listed. */
  let picked = $state(false);
  let listShown = $state(LIST_PAGE);
  let recents = $state<RecentSearch[]>([]);
  let filtersOpen = $state(false);
  /** Drawn: open, or shrinking back into its button. */
  let visible = $state(false);
  /** A press inside opened a page: the screen stays until it lands. */
  let leaving = false;

  type Read<T> = {
    status: 'idle' | 'loading' | 'ok' | 'failed';
    key: string;
    value?: T;
  };
  let start = $state<Read<SearchStart>>({ status: 'idle', key: '' });
  let read = $state<Read<SearchRead>>({ status: 'idle', key: '' });

  /** What you have, for "In your library": read as the screen opens. */
  let library = $state<ReadonlySet<string>>(new Set());

  /** As it was when a page opened from it, for Back. */
  let kept: {
    q: string;
    scope: SearchScope;
    place: SearchKind | null;
    picked: boolean;
    listShown: number;
    scrollTop: number;
    focus: string | null;
  } | null = null;

  let screen = $state<HTMLElement>();
  let inner = $state<HTMLElement>();
  let field = $state<HTMLInputElement>();
  /** The button it grew out of, and goes back into. */
  let opener: Element | null = null;
  /** The last Search button pressed, and when (a fresh search, not Back). */
  let lastPress: { el: Element; at: number } | null = null;
  /** The press it was drawn open by, if it came before its code: read once, at the first opening. */
  let pressedEarly = of.early;

  const wide = new MediaQuery('(min-width: 64rem)');
  const wider = new MediaQuery('(min-width: 80rem)');

  // ── Derived ──────────────────────────────────────────────────────────
  const gated = $derived(gateSearchQuery(q));
  /** The words typed. The server is asked from its floor on; a look that finds here answers from the first letter. */
  const typed = $derived(of.find ? wordsOf(q) : gated ? wordsOf(gated) : []);
  const pick = $derived(
    scope.kind || scope.topic || scope.maker ? scope : null
  );
  const showResults = $derived(
    of.find
      ? typed.length > 0 || (picked && scopeOn(scope))
      : !!gated || (picked && !!pick)
  );
  const belowFloor = $derived(isSearchQueryBelowFloor(q));

  const startValue = $derived(start.status === 'ok' ? start.value : undefined);
  const access = $derived.by<ForYouRead<ForYouAccess>>(() => {
    const read = startValue?.access ?? { ok: false };
    return of.accessAs?.(read) ?? read;
  });
  const yours = $derived<ReadonlySet<string>>(new Set(startValue?.yours ?? []));
  const ctx = $derived<ScopeContext>({ access, library, yours });

  const topicNames = $derived(
    new Map((startValue?.names ?? []).map((t) => [t.slug, t.name]))
  );
  const makerNames = $derived.by(() => {
    const map = new Map<string, string>();
    if (startValue?.makers.ok)
      for (const maker of startValue.makers.value)
        map.set(maker.id, maker.name);
    for (const { piece } of read.value?.pieces ?? []) {
      if (piece.creator.id && piece.creator.name)
        map.set(piece.creator.id, piece.creator.name);
    }
    return map;
  });
  const names: ScopeNames = {
    topic: (slug) => topicNames.get(slug) ?? null,
    maker: (id) => makerNames.get(id) ?? null,
  };

  const fromServer = $derived.by<SearchHit[]>(() => {
    const value =
      read.status === 'ok' || read.status === 'loading'
        ? read.value
        : undefined;
    if (!value) return [];
    return [
      ...value.pieces.map(({ piece, description }) =>
        pieceHit(piece, description)
      ),
      ...value.portals.map(portalHit),
    ];
  });
  const found = $derived(
    of.find?.({ tokens: typed, server: fromServer, place }) ?? {
      hits: typed.length
        ? rankHits(fromServer, typed, { place, topicName: names.topic })
        : fromServer,
      tokens: typed,
      as: null,
    }
  );
  const hits = $derived(found.hits);
  const tokens = $derived(found.tokens);
  const arranged = $derived(
    arrangeResults(hits, scope, ctx, {
      tokens,
      place,
      cap: wide.current ? GROUP_CAP.wide : GROUP_CAP.narrow,
      listShown,
    })
  );
  const topicOrder = $derived((startValue?.names ?? []).map((t) => t.slug));
  const chips = $derived(scopeChips(scope, names));
  const placeholder = $derived(placeholderOf(scope, names, of.org.name));
  const filtersOnCount = $derived(scopeCount(scope));
  const labelOf = (on: SearchScope): string =>
    of.label?.(on) ?? scopeLabel(on, names);
  const where = $derived(
    scopeOn(scope) ? labelOf(scope) : m.search_in_all({ org: of.org.name })
  );

  /** A topic or a maker whose name you typed: one tap narrows to it. */
  const hintTopics = $derived(
    tokens.length
      ? (startValue?.names ?? []).filter(
          (t) => nameFound(t.name, tokens) && scope.topic !== t.slug
        )
      : []
  );
  const hintMakers = $derived(
    tokens.length
      ? [...makerNames].filter(
          ([id, name]) => nameFound(name, tokens) && scope.maker !== id
        )
      : []
  );

  const liveText = $derived.by(() => {
    if (!showResults) return '';
    if (of.find && hits.length > 0) return countLine(arranged.count);
    if (read.status === 'failed') return m.search_failed();
    if (of.find ? waiting : read.status !== 'ok') return m.search_loading();
    return countLine(arranged.count);
  });

  function countLine(n: number): string {
    const said = gated ?? (typed.length > 0 ? q.trim() : null);
    if (!said)
      return n === 1
        ? m.search_pieces_one({ count: '1' })
        : m.search_pieces({ count: String(n) });
    if (n === 0) return m.search_results_live_none({ q: said });
    return n === 1
      ? m.search_count_one({ q: said, where })
      : m.search_count({ count: String(n), q: said, where });
  }

  // ── Reads ────────────────────────────────────────────────────────────
  /**
   * A remote query, fresh on a Retry: kit's `refresh()` of a failed query
   * leaves a new query in its place, so the read after it is a new handle.
   */
  async function settle<T>(
    make: () => Promise<T> & { refresh?: () => Promise<unknown> },
    retry: boolean
  ) {
    if (retry) {
      try {
        await make().refresh?.();
      } catch {
        // The read below says whether it worked.
      }
    }
    return await make();
  }

  const startArgs = $derived({
    orgId: of.org.id,
    kind: scope.kind && scope.kind !== 'portal' ? scope.kind : null,
    topic: scope.topic,
    ...(of.visitor ? { visitor: true } : {}),
  });
  const startKey = $derived(JSON.stringify(startArgs));

  async function readStart(retry = false) {
    const key = startKey;
    const args = startArgs;
    start = {
      status: 'loading',
      key,
      value: start.key === key ? start.value : undefined,
    };
    try {
      const value = await settle(() => getSearchStart(args), retry);
      if (start.key === key) start = { status: 'ok', key, value };
    } catch (error) {
      logger.warn('Search: its start was not read', {
        error: error instanceof Error ? error.message : String(error),
      });
      if (start.key === key) start = { status: 'failed', key };
    }
  }

  const readArgs = $derived(
    gated
      ? { orgId: of.org.id, q: gated }
      : picked && pick
        ? {
            orgId: of.org.id,
            q: '',
            kind: pick.kind,
            topic: pick.topic,
            maker: pick.maker,
          }
        : null
  );
  const readKey = $derived(readArgs ? JSON.stringify(readArgs) : '');
  /** The server is being asked, or will be once the typing rests: nothing found yet is not nothing. */
  const waiting = $derived(
    (readKey !== '' && (read.key !== readKey || read.status === 'loading')) ||
      of.asking?.() === true
  );
  let debounce: ReturnType<typeof setTimeout> | null = null;

  async function readResults(retry = false) {
    const key = readKey;
    const args = readArgs;
    if (!args) {
      read = { status: 'idle', key: '' };
      return;
    }
    // While the next words are read, the last results stay (said so in the count).
    read = { status: 'loading', key, value: read.value };
    try {
      const value = await settle(() => searchOrg(args), retry);
      if (read.key === key) read = { status: 'ok', key, value };
    } catch (error) {
      logger.warn('Search: a search failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      if (read.key === key) read = { status: 'failed', key };
    }
  }

  $effect(() => {
    if (!visible) return;
    void startKey;
    untrack(() => {
      if (start.key !== startKey || start.status === 'idle') void readStart();
    });
  });

  $effect(() => {
    if (!visible) return;
    const key = readKey;
    untrack(() => {
      if (debounce) clearTimeout(debounce);
      if (!key) {
        read = { status: 'idle', key: '' };
        return;
      }
      if (read.key === key && read.status !== 'idle') return;
      // Words wait for a pause in the typing; a pick is read at once.
      debounce = setTimeout(() => void readResults(), gated ? 250 : 0);
    });
  });

  // ── Recent searches: this browser only ───────────────────────────────
  function loadRecents(): RecentSearch[] {
    try {
      return readRecentSearches(
        JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]')
      );
    } catch {
      return [];
    }
  }
  function saveRecents(next: RecentSearch[]) {
    recents = next;
    try {
      if (next.length)
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      else localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // A private window: carry on without them.
    }
  }
  function remember() {
    if (!gated) return;
    saveRecents(
      rememberSearch(
        recents,
        gated,
        scope,
        scopeOn(scope) ? labelOf(scope) : ''
      )
    );
  }

  // ── Opening and closing ──────────────────────────────────────────────
  const backInto = () =>
    opener?.isConnected && opener.getClientRects().length > 0
      ? opener
      : shownSearchButton(wide.current);

  function cover(on: boolean) {
    document.documentElement.toggleAttribute('data-search-open', on);
    coverFrame('search', on);
  }
  // Gone while open (the frame left with it): the page is not left covered.
  $effect(() => () => cover(false));

  /** The last Search button pressed: what the screen grows out of, fresh. */
  function notePress(event: Event) {
    const target =
      event.target instanceof Element
        ? event.target.closest(SEARCH_BUTTONS)
        : null;
    if (target) lastPress = { el: target, at: performance.now() };
  }

  function begin() {
    const pre = pressedEarly;
    pressedEarly = null;
    const fresh =
      lastPress &&
      performance.now() - lastPress.at < 1500 &&
      lastPress.el.isConnected
        ? lastPress.el
        : null;
    const press = pre ? (pre.el?.isConnected ? pre.el : null) : fresh;
    lastPress = null;
    recents = loadRecents();
    library = new Set([
      ...[...(libraryCollection?.state.values() ?? [])]
        .filter((item) => item.content.organizationId === of.org.id)
        .map((item) => item.content.id),
      ...(savedCollection?.state.keys() ?? []),
    ]);
    if (!press && kept) {
      ({ q, scope, place, picked, listShown } = kept);
    } else {
      const everything = !!press?.closest(SEARCH_EVERYTHING);
      q = '';
      scope = everything ? { ...NO_SCOPE } : carriedScope(page.url);
      place = everything ? null : placeOf(page.url.pathname);
      picked = false;
      listShown = LIST_PAGE;
      kept = null;
      const given = press ? null : of.begins?.();
      if (given) seek(given.words, given.scope);
    }
    opener = press ?? shownSearchButton(wide.current);
    cover(true);
    // Inside the tap: the screen is drawn (this effect runs after the DOM is),
    // so the field takes the focus now and a phone's keyboard comes up.
    field?.focus({ preventScroll: true });
    const back = kept;
    if (back && screen) {
      kept = null;
      void tick().then(() => {
        if (!screen) return;
        screen.scrollTop = back.scrollTop;
        const row = back.focus
          ? screen.querySelector<HTMLElement>(
              `[data-sr-key="${CSS.escape(back.focus)}"]`
            )
          : null;
        row?.focus({ preventScroll: true });
      });
    } else {
      if (screen) screen.scrollTop = 0;
      // Opened before its code was in, past the wait's threshold: its frame
      // already stands where it opens (the host's shapes), and becomes it.
      if (
        !pre ||
        !screen ||
        performance.now() - pre.at <
          msOf(getComputedStyle(screen).getPropertyValue('--delay-wait'))
      )
        grow();
    }
  }

  const msOf = (value: string) => {
    const n = Number.parseFloat(value);
    return Number.isFinite(n)
      ? value.trim().endsWith('ms')
        ? n
        : n * 1000
      : 0;
  };

  /**
   * The motion. It grows out of the button's own box, its colour the
   * button's, settling to the page's; the words come in once there is room.
   * The travel spring times it (`--duration-travel`, `--ease-travel`).
   */
  function grow() {
    if (!screen || !inner) return;
    if (reducedMotion()) {
      screen.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: calmMs(),
        easing: 'linear',
      });
      return;
    }
    const from = opener;
    if (!from || from.getClientRects().length === 0) return;
    if (of.motion) {
      of.motion.open(screen, from);
      return;
    }
    const style = getComputedStyle(screen);
    const duration = msOf(style.getPropertyValue('--duration-travel'));
    const easing = style.getPropertyValue('--ease-travel').trim() || 'ease-out';
    screen.animate(
      [
        {
          clipPath: clipFrom(from),
          backgroundColor: getComputedStyle(from).backgroundColor,
        },
        {
          clipPath: 'inset(0px round 0px)',
          backgroundColor: style.backgroundColor,
        },
      ],
      { duration, easing }
    );
    inner.animate(
      [{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }],
      { duration, easing }
    );
  }

  function clipFrom(el: Element): string {
    if (!screen) return 'inset(0)';
    const r = el.getBoundingClientRect();
    const box = screen.getBoundingClientRect();
    const radius = getComputedStyle(el).borderTopLeftRadius || '0px';
    const px = (n: number) => `${Math.max(0, Math.round(n))}px`;
    return `inset(${px(r.top - box.top)} ${px(box.right - r.right)} ${px(box.bottom - r.bottom)} ${px(r.left - box.left)} round ${radius})`;
  }

  /** The crossfade's length under Reduce Motion: the one value with no token (H's --sr-calm). */
  const calmMs = () =>
    screen
      ? msOf(getComputedStyle(screen).getPropertyValue('--search-calm'))
      : 0;

  /** Closed by its own controls (Cancel, Esc): back into the button, and the next one starts fresh. */
  let cancelling = false;
  function cancel() {
    if (!of.open) return;
    kept = null;
    cancelling = true;
    of.open = false;
  }

  function end(viaLeave: boolean) {
    cover(false);
    filtersOpen = false;
    if (debounce) clearTimeout(debounce);
    const back = backInto();
    if (viaLeave || !screen || !inner) {
      visible = false;
      return;
    }
    if (reducedMotion()) {
      const fade = screen.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: calmMs(),
        easing: 'linear',
      });
      fade.onfinish = () => {
        if (!of.open) visible = false;
      };
    } else if (back && of.motion) {
      void of.motion.close(screen, back).then(() => {
        if (!of.open) visible = false;
      });
    } else if (back) {
      const style = getComputedStyle(screen);
      const duration = msOf(style.getPropertyValue('--duration-quick'));
      const easing = style.getPropertyValue('--ease-quick').trim() || 'ease-in';
      inner.animate(
        [{ opacity: 1 }, { opacity: 0, offset: 0.4 }, { opacity: 0 }],
        { duration, easing }
      );
      const shrink = screen.animate(
        [
          { clipPath: 'inset(0px round 0px)' },
          {
            clipPath: clipFrom(back),
            backgroundColor: getComputedStyle(back).backgroundColor,
          },
        ],
        { duration, easing }
      );
      shrink.onfinish = () => {
        if (!of.open) visible = false;
      };
    } else {
      visible = false;
    }
    if (back instanceof HTMLElement) back.focus({ preventScroll: true });
  }

  /** Something inside opened a page: keep how it was, and the step under the page. */
  function keepForBack(focus: string | null) {
    kept = {
      q,
      scope: { ...scope },
      place,
      picked,
      listShown,
      scrollTop: screen?.scrollTop ?? 0,
      focus,
    };
    leaving = true;
  }

  let wasOpen = false;
  $effect(() => {
    const now = of.open;
    untrack(() => {
      if (now === wasOpen) return;
      wasOpen = now;
      if (now) {
        visible = true;
        begin();
      } else {
        const viaLeave = leaving;
        const byCancel = cancelling;
        leaving = false;
        cancelling = false;
        // Closed from outside (Back): Forward brings it back as it was.
        if (!viaLeave && !byCancel && kept === null && (q || scopeOn(scope))) {
          kept = {
            q,
            scope: { ...scope },
            place,
            picked,
            listShown,
            scrollTop: screen?.scrollTop ?? 0,
            focus: null,
          };
        }
        end(viaLeave);
      }
    });
  });

  // A page opened from the screen has landed: the screen goes, and Back
  // returns to it. Any other navigation while it is open (a place in the
  // sidebar) closes it on the way there, as H does.
  afterNavigate((navigation) => {
    if (!of.open) return;
    if (navigation.type === 'popstate' && !leaving) return;
    if (!leaving) keepForBack(null);
    of.onleave();
    of.open = false;
  });

  // ── Presses ──────────────────────────────────────────────────────────
  function openResult(hit: SearchHit) {
    remember();
    keepForBack(hit.key);
  }

  function openTopic() {
    keepForBack(null);
  }

  function setScope(next: SearchScope) {
    scope = next;
    listShown = LIST_PAGE;
    // Nothing typed and nothing narrowed is the start.
    picked = of.find
      ? scopeOn(next)
      : !!gated || !!(next.kind || next.topic || next.maker);
  }

  /** Words and where to look at once: a link that says both. */
  function seek(words: string, next: SearchScope) {
    q = words;
    setScope(next);
  }

  function dropChip(facet: ScopeFacet) {
    const next = { ...scope };
    if (facet === 'lib') next.lib = false;
    else next[facet] = null as never;
    if (facet === 'kind') place = null;
    scope = next;
    listShown = LIST_PAGE;
    if (!gated && !scopeOn(next)) picked = false;
    void tick().then(() => {
      (screen?.querySelector<HTMLElement>('[data-sr-chip]') ?? field)?.focus({
        preventScroll: true,
      });
    });
  }

  function searchAll() {
    scope = { ...NO_SCOPE };
    place = null;
    listShown = LIST_PAGE;
    picked = false;
  }

  function clearWords() {
    q = '';
    if (!scopeOn(scope)) picked = false;
    field?.focus();
  }

  function narrowTo(
    facet: 'topic' | 'maker',
    value: string,
    clearTheWords: boolean
  ) {
    if (clearTheWords) q = '';
    scope = { ...scope, [facet]: value };
    listShown = LIST_PAGE;
    picked = true;
  }

  function seeKind(kind: SearchKind) {
    scope = { ...scope, kind };
    listShown = LIST_PAGE;
    if (screen) screen.scrollTop = 0;
  }

  function useRecent(recent: RecentSearch) {
    q = recent.q;
    scope = { ...NO_SCOPE, ...recent.scope };
    place = recent.scope.kind ?? place;
    picked = false;
    listShown = LIST_PAGE;
    saveRecents(rememberSearch(recents, recent.q, scope, recent.label));
  }

  function forgetRecent(index: number) {
    saveRecents(recents.filter((_, i) => i !== index));
    void tick().then(() => {
      (screen?.querySelector<HTMLElement>('[data-sr-recent]') ?? field)?.focus({
        preventScroll: true,
      });
    });
  }

  // ── The keyboard (a desktop): / or Cmd/Ctrl+K opens, Esc closes, the arrows move ──
  const navs = () =>
    [
      ...(screen?.querySelectorAll<HTMLElement>(
        '[data-sr-body] [data-sr-nav]'
      ) ?? []),
    ].filter((el) => el.getClientRects().length > 0);

  function onKey(event: KeyboardEvent) {
    const key = event.key;
    const mod = event.metaKey || event.ctrlKey;
    const active = document.activeElement as HTMLElement | null;
    if (!of.open) {
      if (opensSearch(event)) {
        if (event.repeat) return;
        event.preventDefault();
        const button = shownSearchButton(wide.current);
        if (button) lastPress = { el: button, at: performance.now() };
        of.open = true;
      }
      return;
    }
    // What is on top of the screen (its Filters, a result's menu) takes the
    // keys: its own Esc closes it first, so by now it may say it is shut.
    const target = event.target instanceof Element ? event.target : null;
    if (
      filtersOpen ||
      event.defaultPrevented ||
      target?.closest(
        '[role="dialog"]:not([data-search-screen]), [role="menu"]'
      )
    ) {
      return;
    }
    if (key === 'Escape') {
      event.preventDefault();
      cancel();
      return;
    }
    if (mod && key.toLowerCase() === 'k') {
      event.preventDefault();
      field?.focus();
      field?.select();
      return;
    }
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      const list = navs();
      if (!list.length) return;
      event.preventDefault();
      const at = active ? list.indexOf(active) : -1;
      if (key === 'ArrowDown')
        (at < 0 ? list[0] : list[Math.min(list.length - 1, at + 1)])?.focus();
      else if (at <= 0) {
        field?.focus();
        field?.setSelectionRange(field.value.length, field.value.length);
      } else list[at - 1]?.focus();
      return;
    }
    // A letter typed on a result goes to the words.
    if (
      key.length === 1 &&
      !mod &&
      !event.altKey &&
      active !== field &&
      active?.closest('[data-sr-body]')
    ) {
      field?.focus();
    }
  }

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    remember();
    const best =
      screen?.querySelector<HTMLElement>('[data-sr-best]') ??
      (gated || typed.length > 0 ? navs()[0] : null);
    // A desktop opens the best match; a phone puts the keyboard away and keeps the results.
    if (wide.current && best) best.click();
    else field?.blur();
  }

  // ── Where a result leads, and what can be chosen before you type ─────
  const hrefOf = (hit: SearchHit): string => {
    if (hit.piece) {
      return buildContentUrl(page.url, {
        slug: hit.piece.slug,
        id: hit.piece.id,
        organizationSlug: hit.piece.organizationSlug ?? of.org.slug,
      });
    }
    if (hit.portal) {
      return buildJourneyUrl(page.url, {
        slug: hit.portal.slug,
        id: hit.portal.pageId,
        organizationSlug: of.org.slug,
      });
    }
    return '/';
  };

  /** Before you type, the Filters choose among what is here (no words, no counts of who or how long). */
  const startGroups = $derived.by(() => {
    const kinds = startValue?.kinds.ok ? startValue.kinds.value : null;
    return {
      kind: kinds
        ? (['video', 'audio', 'written', 'portal'] as const)
            .map((value) => ({
              value,
              count: kinds[value],
              pressed: scope.kind === value,
            }))
            .filter((c) => c.count > 0 || c.pressed)
        : [],
      topic: startValue?.topics.ok
        ? startValue.topics.value.map((t) => ({
            value: t.slug,
            count: t.count,
            pressed: scope.topic === t.slug,
          }))
        : [],
      maker: startValue?.makers.ok
        ? startValue.makers.value.map((mk) => ({
            value: { id: mk.id, name: mk.name },
            count: mk.count,
            pressed: scope.maker === mk.id,
          }))
        : [],
    };
  });

  return {
    // What it holds.
    get q() {
      return q;
    },
    set q(words: string) {
      q = words;
    },
    get scope() {
      return scope;
    },
    get read() {
      return read;
    },
    /** Its start as it was read; absent while it is not. */
    get started() {
      return startValue;
    },
    get startFailed() {
      return start.status === 'failed';
    },
    get startLoading() {
      return start.status === 'loading';
    },
    get recents() {
      return recents;
    },
    /** Drawn: open, or on its way back into its button. */
    get visible() {
      return visible;
    },
    get filtersOpen() {
      return filtersOpen;
    },
    set filtersOpen(next: boolean) {
      filtersOpen = next;
    },

    // What follows from it.
    get gated() {
      return gated;
    },
    get tokens() {
      return tokens;
    },
    /** What was typed was read as these words, for nothing here has it. */
    get readAs() {
      return found.as;
    },
    /** What the server finds is still to come. */
    get waiting() {
      return waiting;
    },
    get showResults() {
      return showResults;
    },
    get belowFloor() {
      return belowFloor;
    },
    get ctx() {
      return ctx;
    },
    get names() {
      return names;
    },
    get hits() {
      return hits;
    },
    get arranged() {
      return arranged;
    },
    get topicOrder() {
      return topicOrder;
    },
    get startGroups() {
      return startGroups;
    },
    get chips() {
      return chips;
    },
    get placeholder() {
      return placeholder;
    },
    get filtersOnCount() {
      return filtersOnCount;
    },
    get hintTopics() {
      return hintTopics;
    },
    get hintMakers() {
      return hintMakers;
    },
    get liveText() {
      return liveText;
    },
    get wide() {
      return wide.current;
    },
    get wider() {
      return wider.current;
    },
    countLine,
    hrefOf,

    // Where it stands: the screen binds these.
    get screen() {
      return screen;
    },
    set screen(el: HTMLElement | undefined) {
      screen = el;
    },
    get inner() {
      return inner;
    },
    set inner(el: HTMLElement | undefined) {
      inner = el;
    },
    get field() {
      return field;
    },
    set field(el: HTMLInputElement | undefined) {
      field = el;
    },

    // What can be done.
    cancel,
    clearWords,
    /** The words were changed by hand. */
    typed() {
      listShown = LIST_PAGE;
      if (!q.trim() && !scopeOn(scope)) picked = false;
    },
    dropChip,
    searchAll,
    setScope,
    seek,
    narrowTo,
    seeKind,
    showMore() {
      listShown += LIST_PAGE;
    },
    useRecent,
    forgetRecent,
    forgetRecents() {
      saveRecents([]);
      field?.focus();
    },
    openResult,
    openTopic,
    /** A link that is neither: the search is there again on Back. */
    openPage() {
      keepForBack(null);
    },
    readStartAgain: () => void readStart(true),
    readAgain: () => void readResults(true),
    onKey,
    onSubmit,
    notePress,
  };
}
