<!--
  @component SearchScreen

  The search screen, for someone inside (Org Home epic 7, Codex-4mxee.7.1;
  prototype H, kit/search.js and kit/search.css, rounds S1 to S3). It replaces
  the command popover for them; a visitor keeps that (CommandPaletteSearch).

  - OPENING. The Search button you pressed grows into the screen: the screen
    is drawn whole and the field takes the focus inside the tap (no await
    before it, so a phone's keyboard comes up at once), then its box opens
    out of the button's. Cancel or Esc shrinks it back. Under Reduce Motion
    nothing travels: a short crossfade. A phone: the whole screen; a desktop:
    the main panel beside the sidebar, which stays usable.
  - WHERE IT LOOKS. It starts where you were (`carriedScope`): a kind view's
    kind, topic and filters, a topic's topic, Your library. They come in as
    chips you can take off, with "Search all of <org>" one tap away. The
    sidebar's "Search everything" starts on everything.
  - BEFORE YOU TYPE. Your recent searches (this browser only), the topics
    (pictures that open the topic's page with the topic move), the makers, a
    little of what is popular, and one quiet ask.
  - AS YOU TYPE. The server's free-text search behind the gate and floor
    (`gateSearchQuery`): one list, words first, a best match, then each kind.
    What lies outside your filters is counted, never hidden. A failed search
    says so, and keeps its box; it never reads as "no results".
  - BACK. Opening it is a history step (the layout's `setShown`), so Back
    closes it. Opening a result or a topic keeps the step under the new page,
    and Back comes back to the search as it was: its words, its chips, where
    it was scrolled, the result you opened focused.
  - ITS CODE. Not in the frame: `SearchScreenHost` reads it in the background
    (Codex-4mxee.10.18 step 6), and draws its frame while it comes if it is
    asked for first; the press it missed is handed on (`early`).
-->
<script lang="ts">
  import { reducedMotion } from '$lib/motion/view-transition';
  import { firstLetter } from '$lib/utils/format';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import {
    gateSearchQuery,
    isSearchQueryBelowFloor,
    SEARCH_MIN_QUERY_LENGTH,
  } from '@codex/validation/pure';
  import { tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { libraryCollection } from '$lib/collections';
  import { savedCollection } from '$lib/collections/saved';
  import { coverFrame } from '$lib/components/layout/cover-frame';
  import { FilterDrawer } from '$lib/components/ui/FilterDrawer';
  import { CheckIcon, ClockIcon, GlobeIcon, LockIcon, SearchIcon, SlidersIcon, XIcon } from '$lib/components/ui/Icon';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import { logger } from '$lib/observability';
  import { getSearchStart, searchOrg } from '$lib/remote/search.remote';
  import {
    arrangeResults,
    carriedScope,
    filterGroups,
    kindName,
    lenName,
    LIST_PAGE,
    GROUP_CAP,
    metaOf,
    NO_SCOPE,
    nameFound,
    passesScope,
    pieceHit,
    placeholderOf,
    placeOf,
    portalHit,
    RECENT_SEARCHES_KEY,
    RECENT_SHOWN,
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
    tagOf,
    toggleScope,
    whoName,
    wordsOf,
  } from '$lib/search/screen';
  import type { SearchRead, SearchStart } from '$lib/server/search';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { buildContentUrl, buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import SearchRow from './SearchRow.svelte';
  import {
    type EarlyPress,
    opensSearch,
    SEARCH_BUTTONS,
    SEARCH_EVERYTHING,
    shownSearchButton,
  } from './search-open';
  import type { SearchMotion } from './search-motion';

  interface Props {
    open?: boolean;
    org: { id: string; slug: string; name: string };
    /** A result or a topic is about to open its page: the step stays under it. */
    onleave?: () => void;
    /**
     * Drawn open, its press made before its code was in (`SearchScreenHost`):
     * that press, which this screen never saw.
     */
    early?: EarlyPress | null;
    /** A look's own way out of the button and back into it; else the screen's. */
    motion?: SearchMotion;
  }

  let { open = $bindable(false), org, onleave, early = null, motion }: Props = $props();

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

  type Read<T> = { status: 'idle' | 'loading' | 'ok' | 'failed'; key: string; value?: T };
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

  let screen = $state<HTMLDivElement>();
  let inner = $state<HTMLDivElement>();
  let field = $state<HTMLInputElement>();
  /** The button it grew out of, and goes back into. */
  let opener: Element | null = null;
  /** The last Search button pressed, and when (a fresh search, not Back). */
  let lastPress: { el: Element; at: number } | null = null;
  /** The press it was drawn open by, if it came before its code: read once, at the first opening. */
  // svelte-ignore state_referenced_locally
  let pressedEarly = early;

  const wide = new MediaQuery('(min-width: 64rem)');
  const wider = new MediaQuery('(min-width: 80rem)');

  // ── Derived ──────────────────────────────────────────────────────────
  const gated = $derived(gateSearchQuery(q));
  const tokens = $derived(gated ? wordsOf(gated) : []);
  const pick = $derived(scope.kind || scope.topic || scope.maker ? scope : null);
  const showResults = $derived(!!gated || (picked && !!pick));
  const belowFloor = $derived(isSearchQueryBelowFloor(q));

  const startValue = $derived(start.status === 'ok' ? start.value : undefined);
  const access = $derived<ForYouRead<ForYouAccess>>(startValue?.access ?? { ok: false });
  const yours = $derived<ReadonlySet<string>>(new Set(startValue?.yours ?? []));
  const ctx = $derived<ScopeContext>({ access, library, yours });

  const topicNames = $derived(new Map((startValue?.names ?? []).map((t) => [t.slug, t.name])));
  const makerNames = $derived.by(() => {
    const map = new Map<string, string>();
    if (startValue?.makers.ok) for (const maker of startValue.makers.value) map.set(maker.id, maker.name);
    for (const { piece } of read.value?.pieces ?? []) {
      if (piece.creator.id && piece.creator.name) map.set(piece.creator.id, piece.creator.name);
    }
    return map;
  });
  const names: ScopeNames = {
    topic: (slug) => topicNames.get(slug) ?? null,
    maker: (id) => makerNames.get(id) ?? null,
  };

  const hits = $derived.by<SearchHit[]>(() => {
    const value = read.status === 'ok' || read.status === 'loading' ? read.value : undefined;
    if (!value) return [];
    const all = [
      ...value.pieces.map(({ piece, description }) => pieceHit(piece, description)),
      ...value.portals.map(portalHit),
    ];
    return tokens.length ? rankHits(all, tokens, { place, topicName: names.topic }) : all;
  });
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
  const placeholder = $derived(placeholderOf(scope, names, org.name));
  const filtersOnCount = $derived(scopeCount(scope));
  const where = $derived(scopeOn(scope) ? scopeLabel(scope, names) : m.search_in_all({ org: org.name }));

  /** A topic or a maker whose name you typed: one tap narrows to it. */
  const hintTopics = $derived(
    tokens.length
      ? (startValue?.names ?? []).filter((t) => nameFound(t.name, tokens) && scope.topic !== t.slug)
      : []
  );
  const hintMakers = $derived(
    tokens.length
      ? [...makerNames].filter(([id, name]) => nameFound(name, tokens) && scope.maker !== id)
      : []
  );

  const liveText = $derived.by(() => {
    if (!showResults) return '';
    if (read.status === 'failed') return m.search_failed();
    if (read.status !== 'ok') return m.search_loading();
    return countLine(arranged.count);
  });

  function countLine(n: number): string {
    if (!gated) return n === 1 ? m.search_pieces_one({ count: '1' }) : m.search_pieces({ count: String(n) });
    if (n === 0) return m.search_results_live_none({ q: gated });
    return n === 1 ? m.search_count_one({ q: gated, where }) : m.search_count({ count: String(n), q: gated, where });
  }

  // ── Reads ────────────────────────────────────────────────────────────
  /**
   * A remote query, fresh on a Retry: kit's `refresh()` of a failed query
   * leaves a new query in its place, so the read after it is a new handle.
   */
  async function settle<T>(make: () => Promise<T> & { refresh?: () => Promise<unknown> }, retry: boolean) {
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
    orgId: org.id,
    kind: scope.kind && scope.kind !== 'portal' ? scope.kind : null,
    topic: scope.topic,
  });
  const startKey = $derived(JSON.stringify(startArgs));

  async function readStart(retry = false) {
    const key = startKey;
    const args = startArgs;
    start = { status: 'loading', key, value: start.key === key ? start.value : undefined };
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
      ? { orgId: org.id, q: gated }
      : picked && pick
        ? { orgId: org.id, q: '', kind: pick.kind, topic: pick.topic, maker: pick.maker }
        : null
  );
  const readKey = $derived(readArgs ? JSON.stringify(readArgs) : '');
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
      return readRecentSearches(JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]'));
    } catch {
      return [];
    }
  }
  function saveRecents(next: RecentSearch[]) {
    recents = next;
    try {
      if (next.length) localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      else localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // A private window: carry on without them.
    }
  }
  function remember() {
    if (!gated) return;
    saveRecents(rememberSearch(recents, gated, scope, scopeOn(scope) ? scopeLabel(scope, names) : ''));
  }

  // ── Opening and closing ──────────────────────────────────────────────
  const backInto = () =>
    opener?.isConnected && opener.getClientRects().length > 0 ? opener : shownSearchButton(wide.current);

  function cover(on: boolean) {
    document.documentElement.toggleAttribute('data-search-open', on);
    coverFrame('search', on);
  }
  // Gone while open (the frame left with it): the page is not left covered.
  $effect(() => () => cover(false));

  /** The last Search button pressed: what the screen grows out of, fresh. */
  function notePress(event: Event) {
    const target = event.target instanceof Element ? event.target.closest(SEARCH_BUTTONS) : null;
    if (target) lastPress = { el: target, at: performance.now() };
  }

  function begin() {
    const pre = pressedEarly;
    pressedEarly = null;
    const fresh = lastPress && performance.now() - lastPress.at < 1500 && lastPress.el.isConnected ? lastPress.el : null;
    const press = pre ? (pre.el?.isConnected ? pre.el : null) : fresh;
    lastPress = null;
    recents = loadRecents();
    library = new Set([
      ...[...(libraryCollection?.state.values() ?? [])]
        .filter((item) => item.content.organizationId === org.id)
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
        const row = back.focus ? screen.querySelector<HTMLElement>(`[data-sr-key="${CSS.escape(back.focus)}"]`) : null;
        row?.focus({ preventScroll: true });
      });
    } else {
      if (screen) screen.scrollTop = 0;
      // Opened before its code was in, past the wait's threshold: its frame
      // already stands where it opens (the host's shapes), and becomes it.
      if (!pre || !screen || performance.now() - pre.at < msOf(getComputedStyle(screen).getPropertyValue('--delay-wait')))
        grow();
    }
  }

  const msOf = (value: string) => {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? (value.trim().endsWith('ms') ? n : n * 1000) : 0;
  };

  /**
   * The motion. It grows out of the button's own box, its colour the
   * button's, settling to the page's; the words come in once there is room.
   * The travel spring times it (`--duration-travel`, `--ease-travel`).
   */
  function grow() {
    if (!screen || !inner) return;
    if (reducedMotion()) {
      screen.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calmMs(), easing: 'linear' });
      return;
    }
    const from = opener;
    if (!from || from.getClientRects().length === 0) return;
    if (motion) {
      motion.open(screen, from);
      return;
    }
    const style = getComputedStyle(screen);
    const duration = msOf(style.getPropertyValue('--duration-travel'));
    const easing = style.getPropertyValue('--ease-travel').trim() || 'ease-out';
    screen.animate(
      [
        { clipPath: clipFrom(from), backgroundColor: getComputedStyle(from).backgroundColor },
        { clipPath: 'inset(0px round 0px)', backgroundColor: style.backgroundColor },
      ],
      { duration, easing }
    );
    inner.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration, easing });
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
  const calmMs = () => (screen ? msOf(getComputedStyle(screen).getPropertyValue('--search-calm')) : 0);

  /** Closed by its own controls (Cancel, Esc): back into the button, and the next one starts fresh. */
  let cancelling = false;
  function cancel() {
    if (!open) return;
    kept = null;
    cancelling = true;
    open = false;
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
      const fade = screen.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calmMs(), easing: 'linear' });
      fade.onfinish = () => {
        if (!open) visible = false;
      };
    } else if (back && motion) {
      void motion.close(screen, back).then(() => {
        if (!open) visible = false;
      });
    } else if (back) {
      const style = getComputedStyle(screen);
      const duration = msOf(style.getPropertyValue('--duration-quick'));
      const easing = style.getPropertyValue('--ease-quick').trim() || 'ease-in';
      inner.animate([{ opacity: 1 }, { opacity: 0, offset: 0.4 }, { opacity: 0 }], { duration, easing });
      const shrink = screen.animate(
        [
          { clipPath: 'inset(0px round 0px)' },
          { clipPath: clipFrom(back), backgroundColor: getComputedStyle(back).backgroundColor },
        ],
        { duration, easing }
      );
      shrink.onfinish = () => {
        if (!open) visible = false;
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
    const now = open;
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
          kept = { q, scope: { ...scope }, place, picked, listShown, scrollTop: screen?.scrollTop ?? 0, focus: null };
        }
        end(viaLeave);
      }
    });
  });

  // A page opened from the screen has landed: the screen goes, and Back
  // returns to it. Any other navigation while it is open (a place in the
  // sidebar) closes it on the way there, as H does.
  afterNavigate((navigation) => {
    if (!open) return;
    if (navigation.type === 'popstate' && !leaving) return;
    if (!leaving) keepForBack(null);
    onleave?.();
    open = false;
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
    picked = !!gated || !!(next.kind || next.topic || next.maker);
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
      (screen?.querySelector<HTMLElement>('.sr-tok') ?? field)?.focus({ preventScroll: true });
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

  function narrowTo(facet: 'topic' | 'maker', value: string, clearTheWords: boolean) {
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
      (screen?.querySelector<HTMLElement>('.sr-rec') ?? field)?.focus({ preventScroll: true });
    });
  }

  // ── The keyboard (a desktop): / or Cmd/Ctrl+K opens, Esc closes, the arrows move ──
  const navs = () =>
    [...(screen?.querySelectorAll<HTMLElement>('.sr__body [data-sr-nav]') ?? [])].filter(
      (el) => el.getClientRects().length > 0
    );

  function onKey(event: KeyboardEvent) {
    const key = event.key;
    const mod = event.metaKey || event.ctrlKey;
    const active = document.activeElement as HTMLElement | null;
    if (!open) {
      if (opensSearch(event)) {
        if (event.repeat) return;
        event.preventDefault();
        const button = shownSearchButton(wide.current);
        if (button) lastPress = { el: button, at: performance.now() };
        open = true;
      }
      return;
    }
    // What is on top of the screen (its Filters) takes the keys: its own Esc
    // closes it first, so by now it may say it is shut.
    const target = event.target instanceof Element ? event.target : null;
    if (filtersOpen || event.defaultPrevented || target?.closest('[role="dialog"]:not([data-search-screen])')) {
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
      if (key === 'ArrowDown') (at < 0 ? list[0] : list[Math.min(list.length - 1, at + 1)])?.focus();
      else if (at <= 0) {
        field?.focus();
        field?.setSelectionRange(field.value.length, field.value.length);
      } else list[at - 1]?.focus();
      return;
    }
    // A letter typed on a result goes to the words.
    if (key.length === 1 && !mod && !event.altKey && active !== field && active?.closest('.sr__body')) {
      field?.focus();
    }
  }

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    remember();
    const best = screen?.querySelector<HTMLElement>('.sr-row--best') ?? (gated ? navs()[0] : null);
    // A desktop opens the best match; a phone puts the keyboard away and keeps the results.
    if (wide.current && best) best.click();
    else field?.blur();
  }

  // ── Words ────────────────────────────────────────────────────────────
  const pieceHref = (hit: SearchHit): string => {
    if (hit.piece) {
      return buildContentUrl(page.url, {
        slug: hit.piece.slug,
        id: hit.piece.id,
        organizationSlug: hit.piece.organizationSlug ?? org.slug,
      });
    }
    if (hit.portal) {
      return buildJourneyUrl(page.url, { slug: hit.portal.slug, id: hit.portal.pageId, organizationSlug: org.slug });
    }
    return '/';
  };
  const pieces = (n: number) => (n === 1 ? m.search_pieces_one({ count: '1' }) : m.search_pieces({ count: String(n) }));
  const initials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => (Array.from(word)[0] ?? '').toUpperCase())
      .join('');
  const topicCoverOf = (slug: string): string | null =>
    startValue?.topics.ok ? (startValue.topics.value.find((t) => t.slug === slug)?.coverImageUrl ?? null) : null;

  // ── The filters ──────────────────────────────────────────────────────
  /** Before you type, the Filters choose among what is here (no words, no counts of who or how long). */
  const startGroups = $derived.by(() => {
    const kinds = startValue?.kinds.ok ? startValue.kinds.value : null;
    return {
      kind: kinds
        ? (['video', 'audio', 'written', 'portal'] as const)
            .map((value) => ({ value, count: kinds[value], pressed: scope.kind === value }))
            .filter((c) => c.count > 0 || c.pressed)
        : [],
      topic: startValue?.topics.ok
        ? startValue.topics.value.map((t) => ({ value: t.slug, count: t.count, pressed: scope.topic === t.slug }))
        : [],
      maker: startValue?.makers.ok
        ? startValue.makers.value.map((mk) => ({ value: { id: mk.id, name: mk.name }, count: mk.count, pressed: scope.maker === mk.id }))
        : [],
    };
  });

  function applyLabel(staged: SearchScope): string {
    if (!showResults) return m.kind_done();
    const n = hits.filter((hit) => passesScope(hit, staged, ctx)).length;
    if (n === 0) return m.search_filter_none();
    return n === 1 ? m.search_filter_show_one() : m.search_filter_show({ count: String(n) });
  }
</script>

<svelte:window onkeydown={onKey} onclickcapture={notePress} onpointerdowncapture={notePress} />

{#snippet groupsOf(view: SearchScope, set: (next: SearchScope) => void, idp: string)}
  {@const g = showResults ? filterGroups(hits, view, ctx, topicOrder, startValue?.who ?? null) : null}
  {@const kinds = g ? g.kind : startGroups.kind}
  {@const topics = g ? g.topic : startGroups.topic}
  {@const makers = g ? g.maker : startGroups.maker}
  <div class="sr-filters">
    {#if kinds.length > 1 || view.kind}
      <div class="sr-fgroup" role="group" aria-labelledby="{idp}-kind">
        <p class="sr-fgroup__label" id="{idp}-kind">{m.search_filter_kind()}</p>
        <div class="sr-fgroup__chips">
          <button type="button" class="sr-fchip" aria-pressed={!view.kind} onclick={() => set({ ...view, kind: null })}>
            {m.search_filter_every_kind()}{#if g}<b>{g.everyKind}</b>{/if}
          </button>
          {#each kinds as choice (choice.value)}
            <button
              type="button"
              class="sr-fchip"
              aria-pressed={choice.pressed}
              disabled={choice.count === 0 && !choice.pressed}
              onclick={() => set(toggleScope(view, 'kind', choice.value))}
            >
              {kindName(choice.value)}<b>{choice.count}</b>
            </button>
          {/each}
        </div>
      </div>
    {/if}
    {#if g?.lib}
      <div class="sr-fgroup" role="group" aria-labelledby="{idp}-lib">
        <p class="sr-fgroup__label" id="{idp}-lib">{m.search_filter_yours()}</p>
        <div class="sr-fgroup__chips">
          <button type="button" class="sr-fchip" aria-pressed={view.lib} onclick={() => set(toggleScope(view, 'lib', true))}>
            {m.search_chip_library()}<b>{g.lib.count}</b>
          </button>
        </div>
      </div>
    {/if}
    {#if topics.length > 0}
      <div class="sr-fgroup" role="group" aria-labelledby="{idp}-topic">
        <p class="sr-fgroup__label" id="{idp}-topic">{m.search_filter_topic()}</p>
        <div class="sr-fgroup__chips">
          {#each topics as choice (choice.value)}
            <button
              type="button"
              class="sr-fchip"
              aria-pressed={choice.pressed}
              disabled={choice.count === 0 && !choice.pressed}
              onclick={() => set(toggleScope(view, 'topic', choice.value))}
            >
              {names.topic(choice.value) ?? choice.value}<b>{choice.count}</b>
            </button>
          {/each}
        </div>
      </div>
    {/if}
    {#if g && g.who.length > 0}
      <div class="sr-fgroup" role="group" aria-labelledby="{idp}-who">
        <p class="sr-fgroup__label" id="{idp}-who">{m.kind_who()}</p>
        <div class="sr-fgroup__chips">
          {#each g.who as choice (choice.value)}
            <button
              type="button"
              class="sr-fchip"
              aria-pressed={choice.pressed}
              disabled={choice.count === 0 && !choice.pressed}
              onclick={() => set(toggleScope(view, 'who', choice.value))}
            >
              {whoName(choice.value)}<b>{choice.count}</b>
            </button>
          {/each}
        </div>
      </div>
    {/if}
    {#if g && g.len.length > 0}
      <div class="sr-fgroup" role="group" aria-labelledby="{idp}-len">
        <p class="sr-fgroup__label" id="{idp}-len">{m.kind_len()}</p>
        <div class="sr-fgroup__chips">
          {#each g.len as choice (choice.value)}
            <button
              type="button"
              class="sr-fchip"
              aria-pressed={choice.pressed}
              disabled={choice.count === 0 && !choice.pressed}
              onclick={() => set(toggleScope(view, 'len', choice.value))}
            >
              {lenName(choice.value, view.kind)}<b>{choice.count}</b>
            </button>
          {/each}
        </div>
      </div>
    {/if}
    {#if makers.length > 1 || view.maker}
      <div class="sr-fgroup" role="group" aria-labelledby="{idp}-maker">
        <p class="sr-fgroup__label" id="{idp}-maker">{m.search_filter_maker()}</p>
        <div class="sr-fgroup__chips">
          {#each makers as choice (choice.value.id)}
            <button
              type="button"
              class="sr-fchip"
              aria-pressed={choice.pressed}
              disabled={choice.count === 0 && !choice.pressed}
              onclick={() => set(toggleScope(view, 'maker', choice.value.id))}
            >
              {choice.value.name}<b>{choice.count}</b>
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </div>
{/snippet}

{#snippet topicCover(topic: { slug: string; name: string; coverImageUrl: string | null }, count: number | null)}
  <a
    class="sr-cover"
    href="/topics/{encodeURIComponent(topic.slug)}"
    data-topic-way={topic.slug}
    data-sr-nav
    onclick={openTopic}
  >
    <span class="sr-cover__media" aria-hidden="true" data-topic-pic>
      {#if topic.coverImageUrl}
        <img src={getThumbnailUrl(topic.coverImageUrl, 'sm')} alt="" loading="lazy" />
      {:else}
        <i>{firstLetter(topic.name) || '·'}</i>
      {/if}
    </span>
    <span class="sr-cover__label">
      <span class="sr-cover__rule" aria-hidden="true"></span>
      <span class="sr-cover__name">{topic.name}</span>
      {#if count !== null}<span class="sr-cover__n">{pieces(count)}</span>{/if}
    </span>
  </a>
{/snippet}

<!-- A waiting row's shapes: its picture and its line. -->
{#snippet skelRow(i: number)}
  <Skeleton class="sr-skel__pic" width={null} height={null} order={i} />
  <Skeleton class="sr-skel__w" width={null} height={null} order={i} />
{/snippet}

{#snippet row(hit: SearchHit, best = false)}
  <li>
    <SearchRow
      {hit}
      href={pieceHref(hit)}
      {tokens}
      tag={tagOf(hit, ctx)}
      meta={metaOf(hit, tokens, names.topic)}
      {best}
      onopen={openResult}
    />
  </li>
{/snippet}

{#snippet partFailed(retry: () => void)}
  <p class="sr-partfail" role="status">
    {m.search_start_failed()}
    <button type="button" class="sr-see" onclick={retry}>{m.search_retry()}</button>
  </p>
{/snippet}

<div
  class="sr"
  bind:this={screen}
  hidden={!(open || visible)}
  role="dialog"
  aria-modal={wide.current ? undefined : 'true'}
  aria-label={m.search_screen()}
  data-results={showResults ? '' : undefined}
  data-search-screen
  data-open={open ? "" : undefined}
>
  <div class="sr__in" bind:this={inner}>
    <header class="sr__top">
      <form class="sr__bar" role="search" action="#" onsubmit={onSubmit}>
        <label class="sr__field" data-field-box>
          <SearchIcon size={20} />
          <span class="sr-only">{m.search_screen()}</span>
          <input
            bind:this={field}
            bind:value={q}
            class="sr__q"
            type="search"
            name="q"
            enterkeyhint="search"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            maxlength={80}
            {placeholder}
            oninput={() => {
              listShown = LIST_PAGE;
              if (!q.trim() && !scopeOn(scope)) picked = false;
            }}
          />
          {#if q}
            <button type="button" class="sr__clear" aria-label={m.search_clear_words()} onclick={clearWords}>
              <XIcon size={20} />
            </button>
          {/if}
        </label>
        <button type="button" class="sr__cancel" onclick={cancel}>
          <span class="sr__cancel-p">{m.search_cancel()}</span>
          <span class="sr__cancel-d"><kbd>Esc</kbd>{m.search_close()}</span>
        </button>
      </form>
      <div class="sr__scope">
        {#if chips.length > 0}
          <div class="sr-scope__row sr-scope__row--chips" role="group" aria-label={m.search_scope_label()}>
            {#each chips as chip (chip.facet)}
              <button type="button" class="sr-tok" aria-label={m.search_chip_remove({ label: chip.label })} onclick={() => dropChip(chip.facet)}>
                {chip.label}<XIcon size={16} />
              </button>
            {/each}
          </div>
          <div class="sr-scope__row">
            <button type="button" class="sr-allbtn" onclick={searchAll}>
              <GlobeIcon size={16} /><span class="sr-allbtn__w">{m.search_all({ org: org.name })}</span>
            </button>
            <button
              type="button"
              class="sr-filt"
              aria-haspopup="dialog"
              aria-label={filtersOnCount ? m.search_filters_on({ count: String(filtersOnCount) }) : m.search_filters()}
              onclick={() => (filtersOpen = true)}
            >
              <SlidersIcon size={16} /><span class="sr-filt__w" aria-hidden="true">{m.search_filters()}</span>
              {#if filtersOnCount}<b aria-hidden="true">{filtersOnCount}</b>{/if}
            </button>
          </div>
        {:else}
          <div class="sr-scope__row">
            <p class="sr-scope__all"><GlobeIcon size={16} /><span>{m.search_searching_all({ org: org.name })}</span></p>
            <button
              type="button"
              class="sr-filt"
              aria-haspopup="dialog"
              aria-label={m.search_filters()}
              onclick={() => (filtersOpen = true)}
            >
              <SlidersIcon size={16} /><span class="sr-filt__w" aria-hidden="true">{m.search_filters()}</span>
            </button>
          </div>
        {/if}
      </div>
    </header>

    <div class="sr__main">
      <div class="sr__body" aria-busy={read.status === 'loading' || start.status === 'loading'}>
        {#if showResults}
          <!-- An each of one, never {#if}: see DockBannerHost (async mode). -->
          {#each [read.status] as status (status)}
            {#if status === 'failed'}
              <div class="sr-fail" role="alert">
                <p class="sr-fail__h">{m.search_failed()}</p>
                <button type="button" class="sr-more" onclick={() => void readResults(true)}>{m.search_retry()}</button>
              </div>
            {:else}
              <Awaits value={read.value ?? PENDING}>
              {#snippet waiting()}
              <p class="sr-count">{m.search_loading()}</p>
              <ul class="sr-list" aria-hidden="true">
                {#each { length: 4 } as _, i (i)}
                  <li class="sr-skel">{@render skelRow(i)}</li>
                {/each}
              </ul>
              {/snippet}
              {#snippet children()}
              <p class="sr-count" id="sr-count" hidden={arranged.count === 0 && arranged.outside.length === 0}>
                {countLine(arranged.count)}
              </p>
              {#if hintTopics.length > 0 || hintMakers.length > 0}
                <div class="sr-chips sr-chips--hint">
                  {#each hintTopics as topic (topic.slug)}
                    {@const picture = topicCoverOf(topic.slug)}
                    <button type="button" class="sr-chip" onclick={() => narrowTo('topic', topic.slug, true)}>
                      <span class="sr-dot" aria-hidden="true">
                        {#if picture}<img src={getThumbnailUrl(picture, 'sm')} alt="" />{:else}{firstLetter(topic.name) || '·'}{/if}
                      </span>
                      <span>{m.search_hint_topic()}{topic.name}</span>
                    </button>
                  {/each}
                  {#each hintMakers as [id, name] (id)}
                    <button type="button" class="sr-chip" onclick={() => narrowTo('maker', id, true)}>
                      <span class="sr-dot sr-dot--who" aria-hidden="true">{firstLetter(name) || '·'}</span>
                      <span>{m.search_hint_maker()}{name}</span>
                    </button>
                  {/each}
                </div>
              {/if}
              {#if arranged.count === 0 && arranged.outside.length > 0}
                <section class="sr-sec sr-out" aria-labelledby="sr-out">
                  <header class="sr-sec__head">
                    <h2 class="sr-sec__h" id="sr-out">{m.search_outside_heading({ org: org.name })} <span class="sr-n">{arranged.outside.length}</span></h2>
                  </header>
                  <ul class="sr-list">
                    {#each arranged.outside.slice(0, wide.current ? 6 : 4) as hit (hit.key)}{@render row(hit)}{/each}
                  </ul>
                  <button type="button" class="sr-allbtn sr-allbtn--big" onclick={searchAll}>
                    <GlobeIcon size={16} />{arranged.outside.length === 1
                      ? m.search_all_count_one({ org: org.name })
                      : m.search_all_count({ org: org.name, count: String(arranged.outside.length) })}
                  </button>
                </section>
              {:else if arranged.count === 0}
                <div class="sr-none">
                  <p class="sr-none__h">{m.search_none({ q: gated ?? '', where: scopeOn(scope) ? ` ${scopeLabel(scope, names)}` : '' })}</p>
                  <ul class="sr-none__try">
                    <li>{m.search_none_spell()}</li>
                    {#if scopeOn(scope)}
                      <li>
                        <button type="button" class="sr-see" onclick={searchAll}>{m.search_all({ org: org.name })}</button>
                        {m.search_none_all_instead({ what: chips.map((chip) => chip.label).join(' · ') })}
                      </li>
                    {/if}
                    <li>{m.search_none_topic()}</li>
                  </ul>
                  {#if startValue?.topics.ok}
                    <div class="sr-covers">
                      {#each startValue.topics.value.slice(0, 6) as topic (topic.slug)}{@render topicCover(topic, null)}{/each}
                    </div>
                  {/if}
                </div>
              {:else}
                {#if arranged.best}
                  <section class="sr-sec" aria-labelledby="sr-best">
                    <header class="sr-sec__head">
                      <h2 class="sr-sec__h" id="sr-best">{arranged.count === 1 ? m.search_the_one() : m.search_best()}</h2>
                    </header>
                    <ul class="sr-list">{@render row(arranged.best, true)}</ul>
                  </section>
                {/if}
                {#if arranged.list}
                  {#if arranged.list.shown.length > 0}
                    <section class="sr-sec" aria-labelledby="sr-list">
                      <header class="sr-sec__head">
                        <h2 class="sr-sec__h" id="sr-list">
                          {arranged.best && scope.kind
                            ? m.search_more_kind({ what: kindName(scope.kind).toLowerCase() })
                            : scope.kind
                              ? kindName(scope.kind)
                              : ''}
                          <span class="sr-n">{arranged.list.total}</span>
                        </h2>
                      </header>
                      <ul class="sr-list">
                        {#each arranged.list.shown as hit (hit.key)}{@render row(hit)}{/each}
                      </ul>
                      {#if arranged.list.total > arranged.list.shown.length}
                        <button type="button" class="sr-more" data-sr-nav onclick={() => (listShown += LIST_PAGE)}>
                          {m.search_show_more({
                            count: String(Math.min(LIST_PAGE, arranged.list.total - arranged.list.shown.length)),
                            total: String(arranged.list.total),
                          })}
                        </button>
                      {/if}
                    </section>
                  {/if}
                {:else}
                  {#each arranged.groups as group (group.kind)}
                    <section class="sr-sec" aria-labelledby="sr-g-{group.kind}">
                      <header class="sr-sec__head">
                        <h2 class="sr-sec__h" id="sr-g-{group.kind}">{kindName(group.kind)} <span class="sr-n">{group.total}</span></h2>
                        {#if group.more}
                          <button type="button" class="sr-see" data-sr-nav onclick={() => seeKind(group.kind)}>
                            {m.search_see_all({ count: String(group.total) })}
                          </button>
                        {/if}
                      </header>
                      <ul class="sr-list">
                        {#each group.shown as hit (hit.key)}{@render row(hit)}{/each}
                      </ul>
                    </section>
                  {/each}
                {/if}
                {#if arranged.outside.length > 0}
                  <section class="sr-sec sr-out" aria-labelledby="sr-out">
                    <header class="sr-sec__head">
                      <h2 class="sr-sec__h" id="sr-out">
                        {arranged.outside.length === 1
                          ? m.search_outside_one({ org: org.name })
                          : m.search_outside_many({ org: org.name, count: String(arranged.outside.length) })}
                      </h2>
                    </header>
                    <ul class="sr-list">
                      {#each arranged.outside.slice(0, 2) as hit (hit.key)}{@render row(hit)}{/each}
                    </ul>
                    <button type="button" class="sr-allbtn" onclick={searchAll}>
                      <GlobeIcon size={16} />{m.search_all({ org: org.name })}
                    </button>
                  </section>
                {/if}
              {/if}
              {/snippet}
              </Awaits>
            {/if}
          {/each}
        {:else}
          {#if belowFloor}
            <p class="sr-count">{m.search_floor({ min: String(SEARCH_MIN_QUERY_LENGTH) })}</p>
          {/if}
          <div class="sr-zero">
            <div class="sr-zero__a">
              {#if recents.length > 0}
                <section class="sr-sec" data-o="rec" aria-labelledby="sr-rec">
                  <header class="sr-sec__head">
                    <h2 class="sr-sec__h" id="sr-rec">{m.search_recent_heading()}</h2>
                    <button type="button" class="sr-see" onclick={() => { saveRecents([]); field?.focus(); }}>{m.search_recent_clear()}</button>
                  </header>
                  <ul class="sr-recs">
                    {#each recents.slice(0, RECENT_SHOWN) as recent, i (recent.q)}
                      <li>
                        <button type="button" class="sr-rec" data-sr-nav onclick={() => useRecent(recent)}>
                          <ClockIcon size={20} />
                          <span class="sr-rec__w"><b>{recent.q}</b>{#if recent.label}<i>{recent.label}</i>{/if}</span>
                        </button>
                        <button type="button" class="sr-rec__x" aria-label={m.search_recent_remove({ q: recent.q })} onclick={() => forgetRecent(i)}>
                          <XIcon size={16} />
                        </button>
                      </li>
                    {/each}
                  </ul>
                </section>
              {/if}
              <section class="sr-sec" data-o="pop" aria-labelledby="sr-pop">
                <header class="sr-sec__head">
                  <h2 class="sr-sec__h" id="sr-pop">
                    {scope.kind && scope.kind !== 'portal' ? m.search_popular_kind({ kind: kindName(scope.kind) }) : m.search_popular()}
                  </h2>
                </header>
                {#if start.status === 'failed' || (startValue && !startValue.popular.ok)}
                  {@render partFailed(() => void readStart(true))}
                {:else}
                  <Awaits value={startValue ?? PENDING}>
                    {#snippet waiting()}
                      <ul class="sr-list" aria-hidden="true">
                        {#each { length: 3 } as _, i (i)}
                          <li class="sr-skel">{@render skelRow(i)}</li>
                        {/each}
                      </ul>
                    {/snippet}
                    {#snippet children(started)}
                      {#if started.popular.ok}
                        <ul class="sr-list">
                          {#each started.popular.value as piece (piece.id)}{@render row(pieceHit(piece, null))}{/each}
                        </ul>
                      {/if}
                    {/snippet}
                  </Awaits>
                {/if}
              </section>
            </div>
            <div class="sr-zero__b">
              {#if start.status === 'failed' || (startValue && !startValue.topics.ok)}
                <section class="sr-sec" data-o="top" aria-labelledby="sr-top">
                  <header class="sr-sec__head"><h2 class="sr-sec__h" id="sr-top">{m.search_topics()}</h2></header>
                  {@render partFailed(() => void readStart(true))}
                </section>
              {:else}
                <Awaits value={startValue ?? PENDING}>
                {#snippet waiting()}
                <section class="sr-sec" data-o="top" aria-labelledby="sr-top">
                  <header class="sr-sec__head"><h2 class="sr-sec__h" id="sr-top">{m.search_topics()}</h2></header>
                  <div class="sr-covers" aria-hidden="true">
                    {#each { length: 4 } as _, i (i)}<Skeleton class="sr-cover-shape" width={null} height={null} order={i} />{/each}
                  </div>
                </section>
                {/snippet}
                {#snippet children(started)}
                {#if started.topics.ok && started.topics.value.length > 1}
                <section class="sr-sec" data-o="top" aria-labelledby="sr-top">
                  <header class="sr-sec__head">
                    <h2 class="sr-sec__h" id="sr-top">
                      {scope.kind ? m.search_topics_kind({ kind: kindName(scope.kind) }) : m.search_topics()}
                    </h2>
                  </header>
                  <div class="sr-covers">
                    {#each started.topics.value as topic (topic.slug)}{@render topicCover(topic, topic.count)}{/each}
                  </div>
                </section>
                {/if}
                {/snippet}
                </Awaits>
              {/if}
              {#if startValue?.makers.ok && startValue.makers.value.length > 1}
                <section class="sr-sec" data-o="mk" aria-labelledby="sr-mk">
                  <header class="sr-sec__head"><h2 class="sr-sec__h" id="sr-mk">{m.search_made_by()}</h2></header>
                  <div class="sr-marks">
                    {#each startValue.makers.value as maker (maker.id)}
                      <button type="button" class="sr-mark" data-sr-nav onclick={() => narrowTo('maker', maker.id, false)}>
                        <span class="sr-mark__l" aria-hidden="true">{initials(maker.name)}</span>
                        <span class="sr-mark__name">{maker.name}</span>
                        <span class="sr-mark__n">{pieces(maker.count)}</span>
                      </button>
                    {/each}
                  </div>
                </section>
              {/if}
              {#each startValue?.ask ? [startValue.ask] : [] as ask (ask.kind)}
                <p class="sr-ask" data-o="ask">
                  {#if ask.kind === 'included'}
                    <CheckIcon size={16} />
                    <span>{m.search_ask_included({ title: ask.title })}</span>
                    <a
                      class="sr-see"
                      href={buildJourneyUrl(page.url, { slug: ask.slug, id: ask.slug, organizationSlug: org.slug })}
                      onclick={() => keepForBack(null)}
                    >{m.search_ask_look_inside()}</a>
                  {:else}
                    <LockIcon size={16} />
                    <span>{ask.count === 1 ? m.search_ask_members_one() : m.search_ask_members({ count: String(ask.count) })}</span>
                    <a class="sr-see" href="/pricing" onclick={() => keepForBack(null)}>{m.search_ask_membership()}</a>
                  {/if}
                </p>
              {/each}
            </div>
          </div>
        {/if}
      </div>
      {#if showResults && wider.current && read.value}
        <aside class="sr__side" aria-labelledby="sr-filters-h">
          <header class="sr-filters__head">
            <h2 class="sr-sec__h" id="sr-filters-h">{m.search_filters()}</h2>
            {#if filtersOnCount}
              <button type="button" class="sr-see" onclick={() => setScope({ ...NO_SCOPE })}>{m.kind_clear()}</button>
            {/if}
          </header>
          {@render groupsOf(scope, setScope, 'srf')}
        </aside>
      {/if}
    </div>
    <p class="sr-only" aria-live="polite">{liveText}</p>
  </div>
</div>

<FilterDrawer
  open={filtersOpen}
  onOpenChange={(next) => (filtersOpen = next)}
  title={m.search_filters()}
  filters={scope}
  sort=""
  defaultFilters={NO_SCOPE}
  defaultSort=""
  onFilterChange={(next) => setScope({ ...next })}
  onSortChange={() => {}}
  onClearAll={() => setScope({ ...NO_SCOPE })}
  activeCount={filtersOnCount}
  {applyLabel}
  doneLabel={m.kind_done()}
  clearLabel={m.kind_clear()}
>
  {#snippet sections({ filters: view, setFilter })}
    <section class="filter-drawer__section sr-fsheet">
      {@render groupsOf(
        view,
        (next) => {
          for (const facet of ['kind', 'topic', 'maker', 'who', 'len', 'lib'] as const) {
            if (next[facet] !== view[facet]) setFilter(facet, next[facet]);
          }
        },
        'srs'
      )}
    </section>
  {/snippet}
</FilterDrawer>

<style>
  :global(html[data-search-open]) {
    overflow: hidden;
  }

  .sr {
    /* The crossfade under Reduce Motion: the duration tokens collapse there
       (tokens/motion.css), and an iPhone swaps a zoom for a short dissolve,
       so this one value has no token yet (prototype H's --sr-calm). The
       Web Animations API plays it, which the collapse does not reach. */
    --search-calm: 160ms;
    /* H's tints, from the brand (kit/kit.css --hp-wash, round S2). */
    --sr-line: color-mix(in oklab, var(--color-text) 14%, transparent);
    --sr-ring: color-mix(in oklab, var(--color-text) 48%, transparent);
    --sr-tint: color-mix(in oklab, var(--color-brand-primary) 6%, var(--color-background));
    --sr-tint-on: color-mix(in oklab, var(--color-brand-primary) 13%, var(--color-background));
    --sr-deep: oklch(from var(--color-brand-primary) 0.24 calc(c * 0.6) h);
    --sr-on-media: oklch(from var(--color-brand-primary) 0.97 0.012 h);
    --sr-on-media-quiet: oklch(from var(--color-brand-primary) 0.86 0.02 h);
    --sr-scrim: oklch(from var(--color-brand-primary) 0.17 calc(c * 0.45) h);
    --sr-chip-h: calc(var(--tap-target-min) * 0.75);
    --sr-text-btn: calc(var(--tap-target-min) * 0.6);
    --sr-pad: var(--space-5);

    position: fixed;
    inset: 0;
    z-index: calc(var(--z-fixed) + 1);
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--color-background);
    color: var(--color-text);
    scroll-padding-block-start: calc(var(--tap-target-min) * 3);
  }

  .sr[hidden] {
    display: none;
  }

  :global([data-theme='dark']) .sr {
    --sr-tint: color-mix(in oklab, var(--color-brand-primary) 9%, var(--color-background));
    --sr-deep: oklch(from var(--color-brand-primary) 0.2 calc(c * 0.55) h);
  }

  .sr__in {
    min-block-size: 100%;
    display: grid;
    grid-template-rows: auto 1fr;
  }

  .sr__top {
    position: sticky;
    inset-block-start: 0;
    z-index: 2;
    display: grid;
    gap: var(--space-3);
    padding: calc(env(safe-area-inset-top, 0px) + var(--space-3)) var(--sr-pad) var(--space-3);
    background: color-mix(in oklab, var(--color-background) 90%, transparent);
    backdrop-filter: blur(var(--blur-lg)) saturate(1.4);
    -webkit-backdrop-filter: blur(var(--blur-lg)) saturate(1.4);
    border-block-end: var(--border-width) var(--border-style) var(--sr-line);
  }

  .sr__bar {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    min-inline-size: 0;
  }

  /* The line is a border and the box carries data-field-box, so base.css
     turns it the focus colour while the field has focus (Codex-c5prp). H
     deepens a hairline instead, which falls under the 3:1 a cue needs. */
  .sr__field {
    flex: 1;
    min-inline-size: 0;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    block-size: var(--tap-target-min);
    padding-inline: var(--space-3) var(--space-1);
    border-radius: var(--radius-full);
    background: var(--sr-tint);
    border: var(--border-width) solid var(--sr-line);
    color: var(--color-text-secondary);
    cursor: text;
  }

  /* Icons sized from the spacing steps, as H's are, so a brand's density
     scales them with the words around them. */
  .sr__field > :global(svg),
  .sr__clear :global(svg),
  .sr-rec > :global(svg) {
    flex: none;
    inline-size: var(--space-5);
    block-size: var(--space-5);
  }

  .sr-tok :global(svg),
  .sr-filt :global(svg),
  .sr-scope__all :global(svg),
  .sr-allbtn :global(svg),
  .sr-rec__x :global(svg),
  .sr-ask > :global(svg) {
    flex: none;
    inline-size: var(--space-4);
    block-size: var(--space-4);
  }

  /* One ring (the field's) whatever the shared input styles say; 16px or
     more, or an iPhone zooms in on focus. */
  .sr .sr__q,
  .sr .sr__q:focus,
  .sr .sr__q:focus-visible {
    flex: 1;
    min-inline-size: 0;
    block-size: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    outline: none;
    box-shadow: none;
    background: none;
    appearance: none;
    font: inherit;
    font-size: max(1rem, var(--text-base));
    color: var(--color-text);
  }

  .sr__q::placeholder {
    color: var(--color-text-secondary);
    opacity: 1;
  }

  .sr__q::-webkit-search-cancel-button {
    appearance: none;
    display: none;
  }

  .sr__clear,
  .sr__cancel,
  .sr-tok,
  .sr-filt,
  .sr-allbtn,
  .sr-see,
  .sr-more,
  .sr-rec,
  .sr-rec__x,
  .sr-chip,
  .sr-mark,
  .sr-fchip {
    font: inherit;
    cursor: pointer;
  }

  .sr__clear {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--sr-chip-h);
    block-size: var(--sr-chip-h);
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text-secondary);
  }

  .sr__cancel {
    flex: none;
    min-block-size: var(--tap-target-min);
    padding-inline: var(--space-1);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font-weight: var(--font-medium);
  }

  .sr__cancel-d {
    display: none;
  }

  .sr :is(button, a):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  /* The scope: where it looks, and what it carries in. */
  .sr__scope {
    display: grid;
    gap: var(--space-2);
    min-inline-size: 0;
  }

  .sr-scope__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    min-inline-size: 0;
  }

  /* Where it looks, then Filters: one line, the words giving way. */
  .sr-scope__row:not(.sr-scope__row--chips) {
    flex-wrap: nowrap;
  }

  .sr-filt {
    margin-inline-start: auto;
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    min-block-size: var(--sr-chip-h);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--sr-line);
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
  }

  .sr-filt b {
    display: grid;
    place-items: center;
    min-inline-size: var(--space-5);
    padding-inline: var(--space-1);
    border-radius: var(--radius-full);
    background: var(--color-text);
    color: var(--color-background);
    font-size: var(--text-xs);
  }

  /* A carried filter is on, and reads as on, quietly: the tint and ink, a quiet ×. */
  .sr-tok {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-block-size: var(--sr-chip-h);
    padding-inline: var(--space-3) var(--space-2);
    border: 0;
    border-radius: var(--radius-full);
    background: var(--sr-tint-on);
    box-shadow: inset 0 0 0 var(--border-width) var(--sr-line);
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    white-space: nowrap;
  }

  .sr-tok :global(svg) {
    color: var(--color-text-secondary);
  }

  .sr-scope__all {
    flex: 1;
    min-inline-size: 0;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .sr-scope__all span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* A long org name gives way, so Filters keeps its place at the row's end. */
  .sr-allbtn__w {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sr-allbtn {
    justify-self: start;
    flex: 0 1 auto;
    min-inline-size: 0;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    min-block-size: var(--sr-text-btn);
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-align: start;
  }

  .sr-allbtn :global(svg) {
    color: var(--color-text-secondary);
  }

  .sr-allbtn--big {
    justify-self: stretch;
    justify-content: center;
    min-block-size: var(--tap-target-min);
    padding-inline: var(--space-4);
    border-radius: var(--radius-full);
    box-shadow: inset 0 0 0 var(--border-width) var(--sr-line);
  }

  @media (hover: hover) {
    .sr-tok:hover,
    .sr-allbtn--big:hover,
    .sr-chip:hover {
      box-shadow: inset 0 0 0 var(--border-width) var(--sr-ring);
    }

    .sr-allbtn:not(.sr-allbtn--big):hover {
      text-decoration: underline;
      text-underline-offset: 0.25em;
    }

    .sr-rec:hover,
    .sr-rec__x:hover {
      background: var(--sr-tint);
    }
  }

  /* ── The body ── */
  .sr__main {
    display: grid;
    align-content: start;
    gap: var(--space-6);
    min-inline-size: 0;
    padding: var(--space-4) var(--sr-pad) calc(var(--space-16) + env(safe-area-inset-bottom, 0px));
  }

  .sr__body {
    display: grid;
    gap: var(--space-6);
    align-content: start;
    min-inline-size: 0;
  }

  .sr-sec {
    display: grid;
    gap: var(--space-2);
    min-inline-size: 0;
  }

  .sr-sec__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-inline-size: 0;
  }

  /* Section names in sentence case, H's own section heads (round S3): the
     heading face, a size down on a phone. Ink: a tool's headings opt out of
     the brand's heading colour, as the side panel's do. */
  .sr .sr-sec__h {
    margin: 0;
    font-family: var(--font-heading);
    font-weight: var(--heading-weight, var(--font-semibold));
    font-size: var(--text-base);
    line-height: var(--leading-snug);
    letter-spacing: normal;
    text-transform: none;
    color: var(--color-text);
  }

  .sr-n {
    margin-inline-start: var(--space-1);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: var(--font-normal);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  /* Everything else you press, in ink, underlined thinly. */
  .sr-see,
  .sr-more {
    flex: none;
    display: inline-flex;
    align-items: center;
    min-block-size: var(--sr-text-btn);
    padding: 0 var(--space-1);
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-decoration: underline;
    text-decoration-color: var(--sr-ring);
    text-decoration-thickness: from-font;
    text-underline-offset: 0.25em;
  }

  .sr-more {
    justify-self: stretch;
    justify-content: center;
    min-block-size: var(--tap-target-min);
    border-radius: var(--radius-full);
    box-shadow: inset 0 0 0 var(--border-width) var(--sr-line);
    text-decoration: none;
  }

  /* Before you type. A phone: one column, the ways in before what is popular. */
  .sr-zero,
  .sr-zero__a,
  .sr-zero__b {
    display: grid;
    gap: var(--space-6);
    align-content: start;
    min-inline-size: 0;
  }

  @media (--below-lg) {
    .sr-zero__a,
    .sr-zero__b {
      display: contents;
    }

    .sr-zero [data-o='rec'] {
      order: 1;
    }

    .sr-zero [data-o='top'] {
      order: 2;
    }

    .sr-zero [data-o='mk'] {
      order: 3;
    }

    .sr-zero [data-o='pop'] {
      order: 4;
    }

    .sr-zero [data-o='ask'] {
      order: 6;
    }
  }

  .sr-recs,
  .sr-list {
    display: grid;
    gap: 0;
    margin: 0;
    padding: 0;
    list-style: none;
    min-inline-size: 0;
  }

  .sr-recs {
    gap: var(--space-1);
  }

  .sr-recs li {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    min-inline-size: 0;
  }

  .sr-rec {
    flex: 1;
    min-inline-size: 0;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-block-size: var(--tap-target-min);
    padding: var(--space-1) var(--space-2);
    margin-inline-start: calc(-1 * var(--space-2));
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: inherit;
    text-align: start;
  }

  .sr-rec > :global(svg) {
    flex: none;
    color: var(--color-text-secondary);
  }

  .sr-rec__w {
    flex: 1;
    min-inline-size: 0;
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
  }

  .sr-rec__w b {
    flex: 0 1 auto;
    min-inline-size: 0;
    font-weight: var(--font-normal);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sr-rec__w i {
    flex: 0 1 auto;
    min-inline-size: 0;
    font-style: normal;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sr-rec__x {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--tap-target-min);
    block-size: var(--tap-target-min);
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text-secondary);
  }

  .sr-chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    min-inline-size: 0;
  }

  .sr-chips--hint {
    margin-block-start: calc(-1 * var(--space-3));
  }

  .sr-chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    max-inline-size: 100%;
    min-block-size: var(--sr-chip-h);
    padding: var(--space-1) var(--space-3) var(--space-1) var(--space-1);
    border: 0;
    border-radius: var(--radius-full);
    background: var(--sr-tint);
    box-shadow: inset 0 0 0 var(--border-width) var(--sr-line);
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
  }

  .sr-dot {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--space-6);
    block-size: var(--space-6);
    border-radius: var(--radius-full);
    background: var(--sr-deep);
    color: var(--sr-on-media);
    font-family: var(--font-heading);
    font-size: var(--text-xs);
  }

  .sr-dot {
    overflow: clip;
  }

  .sr-dot img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .sr-dot--who {
    background: var(--sr-tint-on);
    color: var(--color-text);
  }

  /* The one ask: a quiet line under a hairline, its action in ink. */
  .sr-ask {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1) var(--space-2);
    margin: 0;
    padding: var(--space-4) 0 0;
    border-block-start: var(--border-width) var(--border-style) var(--sr-line);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .sr-ask span {
    flex: 1 1 12rem;
    min-inline-size: 0;
  }

  /* As you type. */
  .sr-count {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    overflow-wrap: anywhere;
  }

  .sr-out {
    padding-block-start: var(--space-4);
    border-block-start: var(--border-width) var(--border-style) var(--sr-line);
  }

  .sr-none {
    display: grid;
    gap: var(--space-4);
    min-inline-size: 0;
  }

  .sr-none__h,
  .sr-fail__h {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    line-height: var(--leading-tight);
    color: var(--color-text);
    overflow-wrap: anywhere;
  }

  .sr-none__try {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: var(--space-2);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .sr-none__try .sr-see {
    padding: 0;
  }

  /* A failed search keeps its box and says so. */
  .sr-fail {
    display: grid;
    gap: var(--space-3);
    justify-items: start;
    padding: var(--space-5);
    border-radius: var(--radius-lg);
    box-shadow: inset 0 0 0 var(--border-width) var(--sr-line);
  }

  .sr-fail .sr-more {
    justify-self: start;
    padding-inline: var(--space-5);
  }

  .sr-partfail {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  /* Loading: the rows' own shapes (Awaits; they breathe and become the rows). */
  .sr-skel {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: var(--space-3);
    padding-block: var(--space-2);
  }

  .sr-skel :global(.sr-skel__pic) {
    inline-size: calc(var(--tap-target-min) * 1.5);
    block-size: calc(var(--tap-target-min) * 1.125);
    border-radius: var(--radius-md);
  }

  .sr-skel :global(.sr-skel__w) {
    block-size: var(--space-4);
    inline-size: 60%;
    border-radius: var(--radius-sm);
  }

  /* Topics as small covers: H's topic plate in little. A shelf that slides on
     a phone; a wrap on a desktop. */
  .sr-covers,
  .sr-marks {
    display: flex;
    gap: var(--space-3);
    margin-inline: calc(-1 * var(--sr-pad));
    padding-inline: var(--sr-pad);
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }

  .sr-covers {
    scroll-snap-type: x mandatory;
    scroll-padding-inline: var(--sr-pad);
  }

  .sr-covers::-webkit-scrollbar,
  .sr-marks::-webkit-scrollbar {
    display: none;
  }

  .sr-cover {
    position: relative;
    isolation: isolate;
    flex: none;
    display: grid;
    align-content: end;
    inline-size: calc(var(--tap-target-min) * 2.75);
    aspect-ratio: 4 / 5;
    padding: 0;
    overflow: clip;
    scroll-snap-align: start;
    border-radius: var(--radius-lg);
    background: var(--sr-deep);
    color: var(--sr-on-media);
    text-align: start;
    text-decoration: none;
  }

  .sr-cover__media {
    position: absolute;
    inset: 0;
    z-index: -2;
  }

  .sr-cover__media img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
    transition: scale var(--duration-slow) var(--ease-out);
  }

  .sr-cover__media i {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-family: var(--font-heading);
    font-size: var(--text-4xl);
    font-style: normal;
    color: color-mix(in oklab, var(--sr-on-media) 30%, transparent);
  }

  .sr-cover::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(
      to top,
      color-mix(in oklab, var(--sr-scrim) 92%, transparent),
      color-mix(in oklab, var(--sr-scrim) 45%, transparent) 55%,
      transparent 85%
    );
  }

  /* A waiting cover is a shape (Awaits): a cover's box. */
  .sr-covers :global(.sr-cover-shape) {
    flex: none;
    inline-size: calc(var(--tap-target-min) * 2.75);
    aspect-ratio: 4 / 5;
    border-radius: var(--radius-lg);
  }

  .sr-cover__label {
    display: grid;
    gap: var(--space-0-5);
    min-inline-size: 0;
    padding: var(--space-3);
  }

  .sr-cover__rule {
    inline-size: var(--space-6);
    block-size: var(--border-width-thick);
    margin-block-end: var(--space-1);
    background: currentColor;
    opacity: 0.8;
  }

  .sr-cover__name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    font-family: var(--font-heading);
    font-size: var(--text-base);
    line-height: var(--leading-tight);
  }

  .sr-cover__n {
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    color: var(--sr-on-media-quiet);
  }

  @media (hover: hover) {
    .sr-cover:hover img {
      scale: 1.04;
    }

    .sr-mark:hover .sr-mark__l {
      box-shadow: inset 0 0 0 var(--border-width) var(--sr-ring);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sr-cover__media img {
      transition: none;
    }
  }

  /* Makers as letter marks: their initials in the heading face on the tint
     (no faces: no portraits of strangers). */
  .sr-mark {
    flex: none;
    display: grid;
    justify-items: center;
    align-content: start;
    gap: var(--space-1);
    inline-size: calc(var(--tap-target-min) * 2);
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    text-align: center;
  }

  .sr-mark__l {
    display: grid;
    place-items: center;
    inline-size: calc(var(--tap-target-min) * 1.375);
    aspect-ratio: 1;
    border-radius: var(--radius-full);
    background: var(--sr-tint);
    box-shadow: inset 0 0 0 var(--border-width) var(--sr-line);
    font-family: var(--font-heading);
    font-size: var(--text-lg);
  }

  /* A name breaks between its words, never inside one. */
  .sr-mark__name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    max-inline-size: 100%;
    overflow: hidden;
    overflow-wrap: normal;
    text-overflow: ellipsis;
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    line-height: var(--leading-tight);
  }

  .sr-mark__n {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  /* The filters: Watch's chips, each with its count; on is ink, so the
     column holds no second accent (round S2). */
  .sr-filters {
    display: grid;
    gap: var(--space-4);
    min-inline-size: 0;
  }

  .sr-filters__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .sr-fgroup {
    display: grid;
    gap: var(--space-2);
  }

  .sr-fgroup__label {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    color: var(--color-text-secondary);
  }

  .sr-fgroup__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .sr-fchip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    max-inline-size: 100%;
    min-block-size: var(--space-11);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-text);
    font-size: var(--text-sm);
  }

  .sr-fchip b {
    font-weight: var(--font-semibold);
    font-variant-numeric: tabular-nums;
  }

  .sr-fchip[aria-pressed='true'] {
    border-color: var(--color-text);
    background: var(--color-text);
    color: var(--color-background);
  }

  .sr-fchip:disabled {
    opacity: var(--opacity-50);
    cursor: default;
  }

  .sr-fchip:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  @media (max-width: 22.5rem) {
    .sr-filt__w {
      display: none;
    }

    .sr-cover {
      inline-size: calc(var(--tap-target-min) * 2.5);
    }
  }

  /* ── A desktop: the main panel beside the sidebar ── */
  @media (--breakpoint-lg) {
    .sr {
      inset-inline-start: var(--frame-sidebar, 0px);
    }

    .sr__top {
      padding-block: var(--space-4);
    }

    .sr__bar,
    .sr__scope {
      inline-size: 100%;
      max-inline-size: var(--container-content);
      margin-inline: auto;
    }

    /* The scope on one line: the chips, Search all, then Filters at the end. */
    .sr__scope {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
    }

    .sr-scope__row {
      display: contents;
    }

    .sr__main {
      inline-size: 100%;
      max-inline-size: calc(var(--container-content) + 2 * var(--sr-pad));
      margin-inline: auto;
      padding-block-start: var(--space-6);
    }

    .sr__cancel {
      color: var(--color-text);
    }

    .sr__cancel-p {
      display: none;
    }

    .sr__cancel-d {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .sr__cancel-d kbd {
      padding: 0 var(--space-1-5);
      border-radius: var(--radius-sm);
      border: var(--border-width) var(--border-style) var(--color-border-strong);
      font: inherit;
      font-size: var(--text-xs);
      color: var(--color-text-secondary);
    }

    .sr-zero {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: var(--space-12);
      align-items: start;
    }

    .sr .sr-sec__h {
      font-size: var(--text-lg);
    }

    .sr-covers,
    .sr-marks {
      flex-wrap: wrap;
      margin-inline: 0;
      padding-inline: 0;
      overflow: visible;
    }

    .sr-cover {
      inline-size: calc(var(--tap-target-min) * 3);
    }
  }

  @media (--breakpoint-xl) {
    /* The filters beside the results, always in view (the side panel's place in Watch). */
    .sr[data-results] .sr__main {
      grid-template-columns: minmax(0, 1fr) var(--control-width-md);
      column-gap: var(--space-12);
      max-inline-size: calc(var(--container-content) + var(--control-width-md) + var(--space-12) + 2 * var(--sr-pad));
    }

    .sr[data-results] .sr__bar,
    .sr[data-results] .sr__scope {
      max-inline-size: calc(var(--container-content) + var(--control-width-md) + var(--space-12));
    }

    .sr__side {
      position: sticky;
      inset-block-start: calc(var(--tap-target-min) * 3);
      align-self: start;
      display: grid;
      gap: var(--space-4);
      padding: var(--space-4);
      border-radius: var(--radius-lg);
      border: var(--border-width) var(--border-style) var(--sr-line);
    }

    .sr[data-results] .sr-filt {
      display: none;
    }
  }
</style>
