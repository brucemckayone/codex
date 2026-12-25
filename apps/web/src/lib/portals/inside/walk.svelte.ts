/**
 * Walking a portal, from inside it: everything that page does that is not
 * drawing. Today's page (PortalInside) and a look of its own draw over the
 * same walk, so what is done, what is next, what is written down and when can
 * never differ between them.
 *
 * It holds:
 *  - what is done: the server's list, then this browser's own once it is
 *    there, and the one just marked;
 *  - the path made from it, the next practice, and how far in it they are;
 *  - each practice's part: the load's two, then one a move, kept for the
 *    visit, and asked again when they ask;
 *  - Mark as done. It is written when they leave the practice (a move, Back,
 *    the page hidden or closed), so Undo never has to take a write back;
 *  - a film or recording that plays to its end: done, when it is their next;
 *  - Welcome back, until something is marked done here;
 *  - where they are, its address kept in step, and Back to where they came from.
 *
 * It does not hold focus, scrolling, words or a drawer: those are the page's,
 * through `WalkEvents`. Going in and ticking go through `./entry` only.
 *
 * Call it while the page's component is being made: it follows its life.
 */
import { onMount, untrack } from 'svelte';
import { browser } from '$app/environment';
import { afterNavigate, goto, replaceState } from '$app/navigation';
import {
  learnPlace,
  loadCourseCompletionsFromServer,
  type PlaybackProgress,
  progressCollection,
  useLiveQuery,
} from '$lib/collections';
import { player } from '$lib/components/player/global-player.svelte';
import type { CourseDashboardData } from '$lib/journeys/types';
import { readPracticeInside } from '$lib/remote/inside.remote';
import { AT_HOME, insideHref, practiceKey } from './address';
import { goIn, tickOff } from './entry';
import {
  daysAway,
  type InsidePractice,
  type InsideView,
  insidePathOf,
  partOf,
} from './model';
import type { InsideAbout, InsidePracticePart, InsideRead } from './types';

type Read = InsideRead<InsidePracticePart>;

/** The page as its load opened it. */
export interface WalkOpened {
  course: { id: string; slug: string; title: string; lede: string | null };
  dashboard: CourseDashboardData;
  /** Where it opens. */
  view: InsideView;
  /** Your next practice's part, and the one on screen's when it is not your next. */
  nextRead: Promise<Read> | null;
  viewRead: Promise<Read> | null;
  about: Promise<InsideRead<InsideAbout>>;
  /** ISO: the load's time, so Welcome back reads the same here as on the server. */
  now: string;
  orgId: string | null;
  /** Where Back goes when the page was opened from outside the app. */
  backHref: string;
}

/** What the page does for itself when something has happened. */
export interface WalkEvents {
  /** They have moved: the page's own scroll, focus and drawer follow. */
  moved?: () => void;
  /** Practice `n` is marked done (the path says so already), its Undo open. */
  marked?: (n: number) => void;
  /** The Undo was pressed: `n` is as it was, and nothing was written. */
  unmarked?: (n: number) => void;
}

/** Marked done here and not yet written. */
interface Just {
  contentId: string;
  n: number;
  source: 'manual' | 'auto';
  /** Said a moment ago: its line draws its tick once, then stands still. */
  fresh: boolean;
}

const FRESH_MS = 900;

const plainClick = (e?: MouseEvent) =>
  !e || !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

export type Walk = ReturnType<typeof createWalk>;

/** @param opened - The page's props, whole: taken apart they stop following the load. */
export function createWalk(opened: WalkOpened, events: WalkEvents = {}) {
  // ── What is done: the server's, then this browser's own (the progress store) ──
  let hydrated = $state(false);
  const progress = useLiveQuery(
    (q) => q.from({ item: progressCollection }),
    undefined,
    { ssrData: [] as PlaybackProgress[] }
  );
  const rows = $derived((progress.data ?? []) as PlaybackProgress[]);
  const ids = $derived(
    new Set(
      opened.dashboard.stages.flatMap((s) =>
        s.practices.map((p) => p.contentId)
      )
    )
  );
  let just = $state<Just | null>(null);
  /**
   * The same, for writing it down. A plain variable: as a page is taken away
   * Svelte reads its state as it was before the last change, so one just
   * written would be written again.
   */
  let unwritten: Just | null = null;
  function hold(next: Just | null) {
    unwritten = next;
    just = next;
  }
  const doneIds = $derived.by(() => {
    const out = new Set(
      hydrated
        ? rows
            .filter((r) => r.practiceCompletedAt && ids.has(r.contentId))
            .map((r) => r.contentId)
        : opened.dashboard.completions.map((c) => c.contentId)
    );
    if (just) out.add(just.contentId);
    return out;
  });
  const path = $derived(insidePathOf(opened.dashboard, doneIds));

  // ── Each practice's part: the load's two, then one per move, kept for the visit ──
  let reads = $state<Record<string, Read>>({});
  const asked = new Map<string, Promise<Read>>();
  function keep(contentId: string, read: Promise<Read>) {
    asked.set(contentId, read);
    read.then((value) => {
      if (asked.get(contentId) !== read) return;
      reads = { ...reads, [contentId]: value };
      // Started again on another device: this one's own place gives way.
      if (value.ok) {
        const { initialProgressSeconds: positionSeconds, restarts } =
          value.value;
        learnPlace(contentId, { positionSeconds, restarts });
      }
    });
  }
  if (browser) {
    untrack(() => {
      const { dashboard, nextRead, viewRead, view } = opened;
      // (the path as the load read it: its next is the one `nextRead` is about)
      const atLoad = insidePathOf(
        dashboard,
        new Set(dashboard.completions.map((c) => c.contentId))
      );
      if (nextRead && atLoad.next) keep(atLoad.next.contentId, nextRead);
      if (viewRead && view.kind === 'practice')
        keep(atLoad.list[view.n].contentId, viewRead);
    });
  }
  function want(x: InsidePractice, again = false) {
    if (!again && asked.has(x.contentId)) return;
    if (again) {
      const { [x.contentId]: _gone, ...rest } = reads;
      reads = rest;
    }
    keep(
      x.contentId,
      readPracticeInside({
        courseId: opened.course.id,
        practice: practiceKey(x),
      }).catch((): Read => ({ ok: false }))
    );
  }

  // ── Where you are in your next practice: playing it now, else where you left it ──
  const nextRow = $derived(
    hydrated && path.next
      ? rows.find((r) => r.contentId === path.next?.contentId)
      : undefined
  );
  const position = $derived.by(() => {
    const x = path.next;
    if (!x) return 0;
    // The live player's place once it has one: a stream that failed (or not
    // yet seeked to your place) reads 0, and must not lose the place you had.
    if (player.piece?.id === x.contentId && player.started && player.time > 0)
      return player.time;
    const read = reads[x.contentId];
    if (read?.ok) return read.value.initialProgressSeconds;
    return nextRow?.positionSeconds ?? 0;
  });
  const part = $derived(partOf(path, position));

  // ── Welcome back: days away, until a practice is marked done here (H `backOf`) ──
  let first = $state(true);
  const away = untrack(() =>
    daysAway(opened.dashboard.enrollment.lastActivityAt, new Date(opened.now))
  );
  const back = $derived(first ? away : null);

  // ── What the page says about the portal (streamed) ──
  let about = $state<InsideAbout | null>(null);
  let aboutSettled = $state(false);
  $effect(() => {
    const read = opened.about;
    let live = true;
    read.then((r) => {
      if (!live) return;
      about = r.ok ? r.value : null;
      aboutSettled = true;
    });
    return () => {
      live = false;
    };
  });

  // ── The view, and moving ──
  let view = $state<InsideView>(untrack(() => opened.view));
  const here = $derived(
    view.kind === 'practice' ? (path.list[view.n] ?? null) : null
  );
  const hrefOf = (v: InsideView) =>
    insideHref(
      opened.course.slug,
      v.kind === 'home' ? AT_HOME : practiceKey(path.list[v.n])
    );
  const portalHref = (slug: string) => insideHref(slug);

  /** Write the done line's completion: it belonged to the page it was said on. */
  function commit() {
    const j = unwritten;
    if (!j) return;
    hold(null);
    void tickOff(opened.dashboard, opened.orgId, j.contentId, j.source);
  }

  function go(next: InsideView, e?: MouseEvent) {
    if (!plainClick(e)) return;
    e?.preventDefault();
    commit();
    view = next;
    replaceState(hrefOf(next), {});
    if (next.kind === 'practice') want(path.list[next.n]);
    events.moved?.();
  }

  // ── Mark as done, Undo, and a film played to its end ──
  function markDone(n: number, source: 'manual' | 'auto' = 'manual') {
    const x = path.list[n];
    if (!x || path.next?.n !== n) return;
    commit();
    hold({ contentId: x.contentId, n, source, fresh: true });
    first = false;
    // (`path` reads the done line's practice as done now)
    events.marked?.(n);
  }
  function undo() {
    const j = unwritten;
    if (!j) return;
    hold(null);
    events.unmarked?.(j.n);
  }
  /** What Undo is about: the same one until it changes, however often it is read. */
  const said = $derived(just && { n: just.n, fresh: just.fresh });
  $effect(() => {
    // The fresh line draws its tick once; drawn again later, it is still.
    if (just?.fresh) {
      const j = just;
      const t = setTimeout(() => {
        if (just === j) hold({ ...j, fresh: false });
      }, FRESH_MS);
      return () => clearTimeout(t);
    }
  });
  let endedFor: string | null = null;
  // The piece that has played to its end, or null: read on every playback tick, but
  // the effect below runs only when it changes, never per tick.
  const endedPiece = $derived.by(() => {
    const id = player.piece?.id;
    const ended =
      player.started &&
      player.paused &&
      player.duration > 0 &&
      player.time >= player.duration - 1;
    return id && ended ? id : null;
  });
  $effect(() => {
    // A film or recording of this portal played to its end counts as done when it is your next.
    const id = endedPiece;
    if (!id) return;
    untrack(() => {
      if (endedFor === id) return;
      const x = path.list.find((p) => p.contentId === id);
      if (!x) return;
      endedFor = id;
      if (path.next?.n === x.n) markDone(x.n, 'auto');
    });
  });

  // ── Back: to where you came from (its own step in history), else For you ──
  let cameFrom: URL | null = null;
  afterNavigate(({ from }) => {
    if (from) cameFrom = from.url;
  });
  function goBack(e?: MouseEvent) {
    if (!plainClick(e)) return;
    e?.preventDefault();
    commit();
    if (cameFrom && cameFrom.origin === location.origin) history.back();
    else void goto(opened.backHref);
  }
  function toPortal(slug: string, e: MouseEvent) {
    if (!plainClick(e)) return;
    e.preventDefault();
    commit();
    void goto(portalHref(slug), { replaceState: true });
  }

  onMount(() => {
    const { dashboard, now, orgId } = opened;
    loadCourseCompletionsFromServer(dashboard.completions, {
      of: [...ids],
      at: now,
    });
    hydrated = true;
    void goIn(dashboard, orgId);
    // The done line's completion is written as you leave, whichever way.
    const onHide = () => {
      if (document.visibilityState === 'hidden') commit();
    };
    addEventListener('pagehide', commit);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      commit();
      removeEventListener('pagehide', commit);
      document.removeEventListener('visibilitychange', onHide);
    };
  });

  return {
    get path() {
      return path;
    },
    /** How far they are in their next practice, when partway. */
    get part() {
      return part;
    },
    /** Days away, while Welcome back is said. */
    get back() {
      return back;
    },
    get about() {
      return about;
    },
    /** `about` has answered, whatever it answered. */
    get aboutSettled() {
      return aboutSettled;
    },
    get view() {
      return view;
    },
    /** The practice on screen; null at the portal's home. */
    get here() {
      return here;
    },
    /** That practice's part; null while it is on its way. */
    get read(): Read | null {
      return here ? (reads[here.contentId] ?? null) : null;
    },
    /** Marked done and not yet written: what Undo is about. */
    get just() {
      return said;
    },
    hrefOf,
    portalHref,
    go,
    goBack,
    toPortal,
    markDone,
    undo,
    /** Ask again for the part on screen. */
    readAgain() {
      if (here) want(here, true);
    },
  };
}
