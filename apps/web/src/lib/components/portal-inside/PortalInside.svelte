<!--
  @component PortalInside

  The inside of a portal, a page of its own (Codex-4mxee.11.1, 11.2;
  prototype H round P8, `kit/portalspace.js`, `home-p8/MERGE.md`). The owner,
  on round P7: "a dedicated inside a portal page... like a staged course. You've
  got a sidebar on the left, full screen, themed like the portals are... not
  reusing the actual sales portal page."

  - Full screen over the frame, in the portal's own world (InsideWorld): the
    frame under it (sidebar, bar, dock, small player) is out of reach while
    it is open, and the layout's own moving background stands still.
  - A desktop (64rem and up): the path is a sidebar on the left (InsideSide);
    the practice plays or reads in the main area.
  - A phone: the practice is the screen, and the path is a drawer from the
    left over the whole width, opened from the bar at the top. Its close,
    Escape, a practice or the portal's home puts it away.
  - It opens where you are (the server decides: `model.ts` landOf). A move
    rewrites the address in place, so Back leaves to where you came from.
  - Mark as done is on your next practice only; a film or recording also
    counts as done when it plays to its end. The done line has its Undo
    until you move on: the completion is written when you leave the
    practice (a move, Back, the page hidden or closed), so Undo never has to
    take a write back.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { browser } from '$app/environment';
  import { afterNavigate, goto, replaceState } from '$app/navigation';
  import '$lib/styles/prose.css';
  import {
    loadCourseCompletionsFromServer,
    markPracticeComplete,
    type PlaybackProgress,
    progressCollection,
    useLiveQuery,
  } from '$lib/collections';
  import { player } from '$lib/components/player/global-player.svelte';
  import { resolveWorld } from '$lib/components/ui/PortalWorld';
  import { stageArc, type WorldArc } from '$lib/components/ui/PortalWorld/world-model';
  import { shaderTone } from '$lib/components/ui/ShaderHero/shader-tone';
  import type { CourseDashboardData } from '$lib/journeys/types';
  import { AT_HOME, insideHref, practiceKey } from '$lib/portals/inside/address';
  import {
    daysAway,
    doneLine,
    type InsidePractice,
    type InsideView,
    insidePathOf,
    partOf,
  } from '$lib/portals/inside/model';
  import type { InsideAbout, InsidePracticePart, InsideRead } from '$lib/portals/inside/types';
  import { readPracticeInside } from '$lib/remote/inside.remote';
  import { pieceHold } from '$lib/piece/piece-hold.svelte';
  import { getThumbnailUrl } from '$lib/utils/image';
  import InsideHome from './InsideHome.svelte';
  import InsideIcon from './InsideIcon.svelte';
  import InsidePracticeView from './InsidePractice.svelte';
  import InsideSide from './InsideSide.svelte';
  import InsideWorld from './InsideWorld.svelte';
  import './inside.css';

  type Read = InsideRead<InsidePracticePart>;

  interface Props {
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

  const { course, dashboard, view: opened, nextRead, viewRead, about: aboutRead, now, orgId, backHref }: Props =
    $props();

  const wide = new MediaQuery('min-width: 64rem');

  // ── What is done: the server's, then this browser's own (the progress store) ──
  let hydrated = $state(false);
  const progress = useLiveQuery((q) => q.from({ item: progressCollection }), undefined, {
    ssrData: [] as PlaybackProgress[],
  });
  const rows = $derived((progress.data ?? []) as PlaybackProgress[]);
  const ids = $derived(new Set(dashboard.stages.flatMap((s) => s.practices.map((p) => p.contentId))));

  /** Marked done here and not yet written: Undo takes it back (written when you move on). */
  let just = $state<{ contentId: string; n: number; source: 'manual' | 'auto'; fresh: boolean } | null>(null);

  const doneIds = $derived.by(() => {
    const out = new Set(
      hydrated
        ? rows.filter((r) => r.practiceCompletedAt && ids.has(r.contentId)).map((r) => r.contentId)
        : dashboard.completions.map((c) => c.contentId)
    );
    if (just) out.add(just.contentId);
    return out;
  });
  const path = $derived(insidePathOf(dashboard, doneIds));

  // ── Each practice's part: the load's two, then one per move, kept for the visit ──
  let reads = $state<Record<string, Read>>({});
  const asked = new Map<string, Promise<Read>>();
  function keep(contentId: string, read: Promise<Read>) {
    asked.set(contentId, read);
    read.then((value) => {
      if (asked.get(contentId) === read) reads = { ...reads, [contentId]: value };
    });
  }
  if (browser) {
    untrack(() => {
      // (the path as the load read it: its next is the one `nextRead` is about)
      const atLoad = insidePathOf(dashboard, new Set(dashboard.completions.map((c) => c.contentId)));
      if (nextRead && atLoad.next) keep(atLoad.next.contentId, nextRead);
      if (viewRead && opened.kind === 'practice') keep(atLoad.list[opened.n].contentId, viewRead);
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
      readPracticeInside({ courseId: course.id, practice: practiceKey(x) }).catch((): Read => ({ ok: false }))
    );
  }

  // ── Where you are in your next practice: playing it now, else where you left it ──
  const nextRow = $derived(
    hydrated && path.next ? rows.find((r) => r.contentId === path.next?.contentId) : undefined
  );
  const position = $derived.by(() => {
    const x = path.next;
    if (!x) return 0;
    // The live player's place once it has one: a stream that failed (or not
    // yet seeked to your place) reads 0, and must not lose the place you had.
    if (player.piece?.id === x.contentId && player.started && player.time > 0) return player.time;
    const read = reads[x.contentId];
    if (read?.ok) return read.value.initialProgressSeconds;
    return nextRow?.positionSeconds ?? 0;
  });
  const part = $derived(partOf(path, position));

  // ── Welcome back: days away, until a practice is marked done here (H `backOf`) ──
  let first = $state(true);
  const away = daysAway(untrack(() => dashboard.enrollment.lastActivityAt), new Date(untrack(() => now)));
  const back = $derived(first ? away : null);

  // ── What the page says about the portal (streamed) ──
  let about = $state<InsideAbout | null>(null);
  let aboutSettled = $state(false);
  $effect(() => {
    const read = aboutRead;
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
  let view = $state<InsideView>(untrack(() => opened));
  const viewX = $derived(view.kind === 'practice' ? (path.list[view.n] ?? null) : null);
  const atOf = (v: InsideView) => (v.kind === 'home' ? AT_HOME : practiceKey(path.list[v.n]));
  const hrefOf = (v: InsideView) => insideHref(course.slug, atOf(v));
  const portalHref = (slug: string) => insideHref(slug);

  let root: HTMLElement | undefined = $state();
  let main: HTMLElement | undefined = $state();
  let side: HTMLElement | undefined = $state();
  let stages: HTMLOListElement | null = $state(null);
  let sideView: InsideSide | undefined = $state();
  let where: HTMLButtonElement | undefined = $state();
  let sideOpen = $state(false);
  let say = $state('');
  let sayTimer = 0;

  /** The one status region: emptied first, so the same words twice are read twice (H `say`). */
  function tell(text: string) {
    clearTimeout(sayTimer);
    say = '';
    if (text) sayTimer = window.setTimeout(() => (say = text), 100);
  }

  /** Write the done line's completion: it belonged to the page it was said on. */
  function commit() {
    const j = just;
    if (!j) return;
    just = null;
    markPracticeComplete(j.contentId, j.source);
  }

  const plainClick = (e?: MouseEvent) =>
    !e || !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

  function go(next: InsideView, e?: MouseEvent) {
    if (!plainClick(e)) return;
    e?.preventDefault();
    commit();
    view = next;
    replaceState(hrefOf(next), {});
    if (next.kind === 'practice') want(path.list[next.n]);
    if (sideOpen) shut(true);
    void tick().then(() => {
      main?.scrollTo({ top: 0, behavior: 'instant' });
      root?.querySelector<HTMLElement>('#insTitle')?.focus({ preventScroll: true });
      sideToHere();
    });
  }

  /** The side's row for where you are, brought into its view (H `sideToHere`). */
  function sideToHere() {
    const list = stages;
    if (!list || !list.clientHeight) return;
    const row = list.querySelector('[aria-current="page"]') ?? list.querySelector('.ins-row[data-s="next"]');
    if (row) {
      const s = list.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      if (r.top < s.top + 8 || r.bottom > s.bottom - 8) list.scrollTop += r.top - s.top - (s.height - r.height) / 2;
    } else {
      list.scrollTop = 0;
    }
    sideView?.edges();
  }

  // ── Mark as done, Undo, and a film played to its end ──
  function markDone(n: number, source: 'manual' | 'auto' = 'manual') {
    const x = path.list[n];
    if (!x || path.next?.n !== n) return;
    commit();
    just = { contentId: x.contentId, n, source, fresh: true };
    first = false;
    // (`path` reads the done line's practice as done now)
    tell(`${doneLine(path, path.list[n])}${path.next ? ` Next: ${path.next.title}.` : ''}`);
    void tick().then(() => root?.querySelector<HTMLElement>('#insMain [data-ins="undo"]')?.focus({ preventScroll: true }));
  }
  function undo() {
    const j = just;
    if (!j) return;
    just = null;
    tell(`Undone. ${path.list[j.n]?.title ?? ''} is next again.`);
    void tick().then(() => root?.querySelector<HTMLElement>(`#insMain [data-ins="done:${j.n}"]`)?.focus({ preventScroll: true }));
  }
  $effect(() => {
    // The fresh line draws its tick once; drawn again later, it is still.
    if (just?.fresh) {
      const j = just;
      const t = setTimeout(() => {
        if (just === j) just = { ...j, fresh: false };
      }, 900);
      return () => clearTimeout(t);
    }
  });
  let endedFor: string | null = null;
  $effect(() => {
    // A film or recording of this portal played to its end counts as done when it is your next.
    const id = player.piece?.id;
    const ended = player.started && player.paused && player.duration > 0 && player.time >= player.duration - 1;
    if (!id || !ended) return;
    untrack(() => {
      if (endedFor === id) return;
      const x = path.list.find((p) => p.contentId === id);
      if (!x) return;
      endedFor = id;
      if (path.next?.n === x.n) markDone(x.n, 'auto');
    });
  });

  // ── The path on a phone: a drawer from the left ──
  function open(byKey: boolean) {
    if (wide.current) return;
    sideOpen = true;
    void tick().then(() => {
      sideToHere();
      const to = byKey
        ? (side?.querySelector<HTMLElement>('[aria-current="page"]') ?? side?.querySelector<HTMLElement>('.ins-home'))
        : side;
      to?.focus({ preventScroll: true });
    });
  }
  function shut(quietly = false) {
    sideOpen = false;
    if (!quietly && !wide.current) void tick().then(() => where?.focus({ preventScroll: true }));
  }
  $effect(() => {
    if (wide.current) untrack(() => (sideOpen = false));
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
    else void goto(backHref);
  }
  function toPortal(slug: string, e: MouseEvent) {
    if (!plainClick(e)) return;
    e.preventDefault();
    commit();
    void goto(portalHref(slug), { replaceState: true });
  }

  // ── The world: at the depth of the stage you are in ──
  const stageNow = $derived(
    viewX ? path.stages[viewX.stage] : path.finished ? path.stages[path.stages.length - 1] : (path.next ? path.stages[path.next.stage] : path.stages[0])
  );
  const arc = $derived<WorldArc>(
    stageNow ? { travel: stageNow.i, ...stageArc(stageNow.i, path.stages.length) } : { travel: 0, ...stageArc(0, 1) }
  );
  const world = $derived(resolveWorld(about?.world ?? null));
  const cover = $derived(about?.cover ? getThumbnailUrl(about.cover, 'md') : null);
  let drawn = $state(false);
  /**
   * Its ground's colours, until its world paints its own: those of the card
   * it was opened from, when the press held them (step 5, idea 4: the card's
   * world opens into the inside). The same palette, so the held frame hands
   * over to this page with nothing changing.
   */
  function groundAtPress(): Record<string, string> {
    const held = pieceHold.current;
    if (held?.page !== 'inside' || !held.ground) return {};
    if (held.href.split('?')[0]?.replace(/\/$/, '') !== `/journeys/${course.slug}/dashboard`) return {};
    return { '--pp-bg': held.ground.bg, '--pp-g1': held.ground.g1, '--pp-g2': held.ground.g2 };
  }
  let vars = $state<Record<string, string>>(groundAtPress());
  const style = $derived(Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';'));
  /** The words it keeps its light from: the page's column, and the path where it shows. */
  function words(): Element[] {
    if (!root) return [];
    const out: Element[] = [];
    const onPhone = !wide.current;
    const page = onPhone && sideOpen ? null : root.querySelector('.ins-page');
    if (page) out.push(page);
    if (!onPhone || sideOpen) {
      const path = root.querySelector('.ins-side__in');
      if (path) out.push(path);
    }
    return out;
  }

  onMount(() => {
    loadCourseCompletionsFromServer(dashboard.completions);
    hydrated = true;
    const html = document.documentElement;
    html.setAttribute('data-ins-open', '');
    // What it covers is out of reach while it is open: Tab never leaves the page (H).
    const inerted: Element[] = [];
    for (let el: Element | null = root ?? null; el && el !== document.body; el = el.parentElement) {
      for (const sibling of el.parentElement?.children ?? []) {
        if (sibling === el || sibling.hasAttribute('inert') || sibling.matches('script, style, link')) continue;
        sibling.setAttribute('inert', '');
        inerted.push(sibling);
      }
    }
    // The app's own moving background stands still under the page: it is covered.
    const letGo = shaderTone.hold();
    // The keys meant for what it covers do not reach it (H round P8b): the
    // search's / and Cmd/Ctrl+K, the sidebar's [. Escape is the page's: its
    // path first (a phone), then Back. The frame listens on window as the
    // event bubbles, so this, in the capture phase, is heard first.
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === 'Escape') {
        // (a dialog of the page's own, the recording's immersive view, closes first)
        if ((e.target as Element | null)?.closest?.('dialog, [role="dialog"]')) return;
        e.stopImmediatePropagation();
        if (sideOpen) shut();
        else goBack();
        return;
      }
      if ((e.key === '/' && !mod) || (mod && e.key.toLowerCase() === 'k') || (e.key === '[' && !mod)) {
        const t = e.target as HTMLElement | null;
        if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
        e.stopImmediatePropagation();
      }
    };
    addEventListener('keydown', onKey, true);
    // The done line's completion is written as you leave, whichever way.
    const onHide = () => {
      if (document.visibilityState === 'hidden') commit();
    };
    addEventListener('pagehide', commit);
    document.addEventListener('visibilitychange', onHide);
    requestAnimationFrame(sideToHere);
    return () => {
      commit();
      html.removeAttribute('data-ins-open');
      for (const el of inerted) el.removeAttribute('inert');
      letGo();
      removeEventListener('keydown', onKey, true);
      removeEventListener('pagehide', commit);
      document.removeEventListener('visibilitychange', onHide);
      clearTimeout(sayTimer);
    };
  });
</script>

<section
  bind:this={root}
  id="ins"
  class="ins"
  data-theme="dark"
  data-view={view.kind}
  data-canvas={drawn ? '' : undefined}
  data-side-open={sideOpen ? '' : undefined}
  aria-labelledby="insTitle"
>
  <div class="ins-in" data-org-brand {style}>
    {#if aboutSettled}
      {#key `${world}|${cover ?? ''}`}
        <InsideWorld
          {world}
          {cover}
          name={`A portal's inside: ${course.title}`}
          {arc}
          {words}
          onpaint={(next) => (vars = next)}
          ondrawn={() => (drawn = true)}
        />
      {/key}
    {/if}
    <div class="ins-glow" aria-hidden="true"></div>

    <header class="ins-top" inert={sideOpen && !wide.current}>
      <a class="ins-icon" href={backHref} aria-label="Back" data-ins="back" onclick={goBack}><InsideIcon name="back" /></a>
      <button
        bind:this={where}
        class="ins-where"
        type="button"
        data-ins="side"
        aria-expanded={sideOpen}
        aria-controls="insSide"
        onclick={(e) => (sideOpen ? shut() : open(e.detail === 0))}
      >
        <span class="ins-where__n">{path.finished ? 'All walked' : `${path.done} of ${path.total}`}</span>
        <span class="ins-where__name">{course.title}</span>
        <InsideIcon name="down" />
      </button>
    </header>

    <div class="ins-body">
      <nav
        bind:this={side}
        class="ins-side"
        id="insSide"
        aria-label="The portal"
        tabindex="-1"
        inert={!wide.current && !sideOpen}
      >
        <InsideSide
          bind:this={sideView}
          bind:list={stages}
          {path}
          {part}
          {view}
          title={course.title}
          {backHref}
          {hrefOf}
          onGo={go}
          onBack={goBack}
          onShut={() => shut()}
        />
      </nav>
      <main bind:this={main} class="ins-main" id="insMain" tabindex="-1" inert={sideOpen && !wide.current}>
        {#if view.kind === 'practice' && viewX}
          {#key viewX.contentId}
            <InsidePracticeView
              {path}
              n={viewX.n}
              {part}
              {back}
              title={course.title}
              selfHref={hrefOf(view)}
              read={reads[viewX.contentId] ?? null}
              just={just ? { n: just.n, fresh: just.fresh } : null}
              {orgId}
              byMembership={about?.byMembership ?? false}
              {hrefOf}
              onGo={go}
              onDone={(n) => markDone(n)}
              onUndo={undo}
              onRetry={() => viewX && want(viewX, true)}
            />
          {/key}
        {:else}
          <InsideHome
            {path}
            {part}
            back={back != null}
            title={course.title}
            lede={course.lede}
            {about}
            {orgId}
            {hrefOf}
            {portalHref}
            onGo={go}
            onPortal={toPortal}
          />
        {/if}
      </main>
    </div>
    <p class="ins-say" id="insSay" role="status">{say}</p>
  </div>
</section>
