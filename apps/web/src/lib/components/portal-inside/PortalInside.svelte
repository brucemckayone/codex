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
    until you move on.

  What it does (what is done and next, each practice's part, Mark as done and
  its Undo, moving, Back) is the walk's: `$lib/portals/inside/walk.svelte.ts`.
  This draws it, and keeps its own focus, scroll, words and drawer.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import '$lib/styles/prose.css';
  import { resolveWorld } from '$lib/components/ui/PortalWorld';
  import { stageArc, type WorldArc } from '$lib/components/ui/PortalWorld/world-model';
  import { groundUnderHold } from '$lib/portals/inside/held-ground';
  import { doneLine } from '$lib/portals/inside/model';
  import { createWalk, type WalkOpened } from '$lib/portals/inside/walk.svelte';
  import { takeOverPage } from '$lib/portals/take-over';
  import { getThumbnailUrl } from '$lib/utils/image';
  import InsideHome from './InsideHome.svelte';
  import InsideIcon from './InsideIcon.svelte';
  import InsidePracticeView from './InsidePractice.svelte';
  import InsideSide from './InsideSide.svelte';
  import InsideWorld from './InsideWorld.svelte';
  import './inside-frame.css';
  import './inside.css';

  const props: WalkOpened = $props();

  const walk = createWalk(props, {
    moved() {
      if (sideOpen) shut(true);
      void tick().then(() => {
        main?.scrollTo({ top: 0, behavior: 'instant' });
        root?.querySelector<HTMLElement>('#insTitle')?.focus({ preventScroll: true });
        sideToHere();
      });
    },
    marked(n) {
      const { path } = walk;
      tell(`${doneLine(path, path.list[n])}${path.next ? ` Next: ${path.next.title}.` : ''}`);
      void tick().then(() => root?.querySelector<HTMLElement>('#insMain [data-ins="undo"]')?.focus({ preventScroll: true }));
    },
    unmarked(n) {
      tell(`Undone. ${walk.path.list[n]?.title ?? ''} is next again.`);
      void tick().then(() => root?.querySelector<HTMLElement>(`#insMain [data-ins="done:${n}"]`)?.focus({ preventScroll: true }));
    },
  });
  const path = $derived(walk.path);

  const wide = new MediaQuery('min-width: 64rem');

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

  // ── The world: at the depth of the stage you are in ──
  const stageNow = $derived(
    walk.here ? path.stages[walk.here.stage] : path.finished ? path.stages[path.stages.length - 1] : (path.next ? path.stages[path.next.stage] : path.stages[0])
  );
  const arc = $derived<WorldArc>(
    stageNow ? { travel: stageNow.i, ...stageArc(stageNow.i, path.stages.length) } : { travel: 0, ...stageArc(0, 1) }
  );
  const world = $derived(resolveWorld(walk.about?.world ?? null));
  const cover = $derived(walk.about?.cover ? getThumbnailUrl(walk.about.cover, 'md') : null);
  let drawn = $state(false);
  /**
   * Its ground's colours, until its world paints its own: those the held
   * inside it lands under was drawn on, the card's it was opened from (step
   * 5, idea 4), so the hold lets go with nothing changing.
   */
  let vars = $state<Record<string, string>>(
    groundUnderHold(typeof document === 'undefined' ? undefined : document)
  );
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
        else walk.goBack();
        return;
      }
      if ((e.key === '/' && !mod) || (mod && e.key.toLowerCase() === 'k') || (e.key === '[' && !mod)) {
        const t = e.target as HTMLElement | null;
        if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
        e.stopImmediatePropagation();
      }
    };
    // Out of reach, and the background still, under it while it is open (H).
    const restore = takeOverPage(root, { mark: 'data-ins-open', onKey });
    requestAnimationFrame(sideToHere);
    return () => {
      restore();
      clearTimeout(sayTimer);
    };
  });
</script>

<section
  bind:this={root}
  id="ins"
  class="ins"
  data-theme="dark"
  data-view={walk.view.kind}
  data-canvas={drawn ? '' : undefined}
  data-side-open={sideOpen ? '' : undefined}
  aria-labelledby="insTitle"
>
  <div class="ins-in" data-org-brand {style}>
    {#if walk.aboutSettled}
      {#key `${world}|${cover ?? ''}`}
        <InsideWorld
          {world}
          {cover}
          name={`A portal's inside: ${props.course.title}`}
          {arc}
          {words}
          onpaint={(next) => (vars = next)}
          ondrawn={() => (drawn = true)}
        />
      {/key}
    {/if}
    <div class="ins-glow" aria-hidden="true"></div>

    <header class="ins-top" inert={sideOpen && !wide.current}>
      <a class="ins-icon" href={props.backHref} aria-label="Back" data-ins="back" onclick={walk.goBack}><InsideIcon name="back" /></a>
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
        <span class="ins-where__name">{props.course.title}</span>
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
          part={walk.part}
          view={walk.view}
          title={props.course.title}
          backHref={props.backHref}
          hrefOf={walk.hrefOf}
          onGo={walk.go}
          onBack={walk.goBack}
          onShut={() => shut()}
        />
      </nav>
      <main bind:this={main} class="ins-main" id="insMain" tabindex="-1" inert={sideOpen && !wide.current}>
        {#if walk.here}
          {#key walk.here.contentId}
            <InsidePracticeView
              {path}
              n={walk.here.n}
              part={walk.part}
              back={walk.back}
              title={props.course.title}
              selfHref={walk.hrefOf(walk.view)}
              read={walk.read}
              just={walk.just}
              orgId={props.orgId}
              byMembership={walk.about?.byMembership ?? false}
              hrefOf={walk.hrefOf}
              onGo={walk.go}
              onDone={(n) => walk.markDone(n)}
              onUndo={walk.undo}
              onRetry={walk.readAgain}
            />
          {/key}
        {:else}
          <InsideHome
            {path}
            part={walk.part}
            back={walk.back != null}
            title={props.course.title}
            lede={props.course.lede}
            about={walk.about}
            orgId={props.orgId}
            hrefOf={walk.hrefOf}
            portalHref={walk.portalHref}
            onGo={walk.go}
            onPortal={walk.toPortal}
          />
        {/if}
      </main>
    </div>
    <p class="ins-say" id="insSay" role="status">{say}</p>
  </div>
</section>
