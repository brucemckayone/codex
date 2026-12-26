<!--
  @component The inside of a portal, in the drawn look. The same walk through
  it as `$lib/components/portal-inside/PortalInside.svelte`, by the same rules
  and the same writes (`$lib/portals/inside/walk.svelte`); only the drawing is
  its own, and two of its ways: each move is a step in history, and any
  practice can be done in any order.

  It is a page of the space, on the one dark ground there is, with the frame
  round it. Its home is the rings, large, and the path. A practice has the
  rings small at its side. When a stage closes, or the whole of it, the page
  gives way to that for a moment (`Finished`).
-->
<script module lang="ts">
  import sheet from '../styles/portal.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import '$lib/styles/prose.css';
  import { hasPlayerHost, player } from '$lib/components/player/global-player.svelte';
  import { toast } from '$lib/components/ui/Toast';
  import { type InsidePath, type InsidePractice, stageName } from '$lib/portals/inside/model';
  import { startPracticeInTap } from '$lib/portals/inside/start';
  import { createWalk, type WalkOpened } from '$lib/portals/inside/walk.svelte';
  import * as m from '$paraglide/messages';
  import { createSteps } from '../move/steps';
  import { toPlace } from '../portal/at-place';
  import Finished from '../portal/Finished.svelte';
  import Home from '../portal/Home.svelte';
  import PathDrawer from '../portal/PathDrawer.svelte';
  import Practice from '../portal/Practice.svelte';
  import { finishedBy, onwardFrom, type PathRing, ringsOf } from '../portal/words';

  // Whole, not taken apart: the walk follows it as the load runs again.
  const props: WalkOpened = $props();
  const uid = $props.id();
  // Read while the page is made: the player's host is a context.
  const hosted = hasPlayerHost();

  let root = $state<HTMLElement>();
  /** A move inside it is no navigation: the look is asked to draw it here. */
  const steps = createSteps();
  onMount(steps.watch);

  const walk = createWalk(
    props,
    {
      leaving: (next, { back, event }) =>
        steps.leave({ from: walk.hrefOf(walk.view), to: walk.hrefOf(next), back, event }),
      moved,
      marked,
      // Finished somewhere else: told here once, from its last practice on.
      finished: () => {
        if (walk.path.finished) moment = lastOf(walk.path);
      },
    },
    { steps: true, anyOrder: true, ownPlace: true }
  );
  const course = $derived(props.course);
  /** Finished once, and practices were added since: it stays finished, and there is one to do. */
  const more = $derived(!!props.dashboard.enrollment.completedAt && !walk.path.finished);

  // ── What is said aloud ──
  let say = $state('');
  let sayTimer: ReturnType<typeof setTimeout> | undefined;
  /** Emptied first, so the same words twice are read twice. */
  function tell(words: string) {
    clearTimeout(sayTimer);
    say = '';
    sayTimer = setTimeout(() => (say = words), 100);
  }
  onMount(() => () => clearTimeout(sayTimer));

  // ── Moving inside it ──
  /** How far down each place was when it was left, for the browser's Back. */
  const left = new Map<string, number>();
  let standing = walk.hrefOf(walk.view);
  let onScreen = walk.here?.contentId ?? null;
  /** The browser's Back brought them: the page is put back as it was left, and no read opens at its place. */
  let byBack = $state(false);
  function moved({ back }: { back: boolean }) {
    if (!back) left.set(standing, scrollY);
    byBack = back;
    standing = walk.hrefOf(walk.view);
    const was = onScreen;
    onScreen = walk.here?.contentId ?? null;
    const top = back ? (left.get(standing) ?? 0) : 0;
    moment = null;
    void tick().then(() => {
      scrollTo({ top, behavior: 'instant' });
      if (!back) toPlace(root);
      root?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
      // One that is done and stands still does not follow them about.
      const over = was !== null && was !== onScreen && player.piece?.id === was && player.paused;
      if (over && walk.path.list.some((x) => x.contentId === was && x.state === 'done')) player.close();
      steps.land();
    });
  }

  /** Open a practice and begin it: a film or a recording plays in this press. */
  function start(n: number, event: MouseEvent) {
    const x = walk.path.list[n];
    if (!x) return;
    startPracticeInTap(
      event,
      { courseSlug: course.slug, courseId: course.id, title: course.title },
      {
        contentId: x.contentId,
        slug: x.slug,
        title: x.title,
        contentType: x.kind === 'article' ? 'written' : x.kind,
        durationSeconds: x.seconds,
        thumbnailUrl: x.image,
      },
      hosted
    );
    walk.go({ kind: 'practice', n }, event);
  }

  // ── The path, on a phone ──
  let drawer = $state(false);
  let opener = $state<HTMLElement>();
  function onpath(from: HTMLElement) {
    opener = from;
    drawer = true;
  }

  // ── Done, and not done ──
  /** Where they were in the one they say is done; one that ended was at its end. */
  let pressedAt: number | null = null;
  const ENDED_AT = 0.97;

  async function toggle(n: number) {
    const x = walk.path.list[n];
    if (!x) return;
    if (x.state !== 'done') {
      pressedAt = walk.part?.n === n ? walk.part.pct / 100 : 0;
      // Said to be done while it plays: it stops.
      if (player.piece?.id === x.contentId && player.started && !player.paused) player.toggle();
      walk.markDone(n);
      return;
    }
    // What was said of it is no longer so; the toast says what is.
    tell('');
    if (await walk.markNotDone(n)) toast.add({ variant: 'neutral', title: m.drawn_inside_not_done() });
    else toast.error(m.drawn_inside_not_taken());
  }

  function marked(n: number, was: InsidePath) {
    const now = walk.path;
    const x = now.list[n];
    const at = pressedAt ?? ENDED_AT;
    pressedAt = null;
    if (!x) return;
    tell(
      now.next
        ? m.drawn_inside_said_next({ title: x.title, next: now.next.title })
        : m.drawn_inside_said({ title: x.title })
    );
    const what = finishedBy(was, now, n);
    if (what) moment = momentOf(ringsOf(was), now, x, at, what === 'stage');
  }

  // ── A stage, or all of it, is finished ──
  interface Moment {
    was: PathRing[];
    now: PathRing[];
    done: number;
    at: number;
    stage: string | null;
    next: { name: string; gloss: string | null; n: number } | null;
  }
  let moment = $state.raw<Moment | null>(null);

  function momentOf(was: PathRing[], path: InsidePath, x: InsidePractice, at: number, stage: boolean): Moment {
    const onward = stage ? onwardFrom(path, x.n) : null;
    const to = onward && path.stages[onward.stage];
    return {
      was,
      now: ringsOf(path),
      done: x.n + 1,
      at,
      stage: stage ? stageName(path.stages[x.stage]) : null,
      next: onward && to ? { name: stageName(to), gloss: to.gloss, n: onward.n } : null,
    };
  }

  /** The finish as it was, from its last practice on: to see again, or for the first time here. */
  function lastOf(path: InsidePath): Moment | null {
    const x = path.list.at(-1);
    if (!x) return null;
    const was = ringsOf(path).map((ring, i) =>
      i === x.stage
        ? {
            ...ring,
            done: ring.done - 1,
            practices: ring.practices.map((one, j) => (j === ring.practices.length - 1 ? { done: false } : one)),
          }
        : ring
    );
    return momentOf(was, path, x, 0, false);
  }

  async function answer(what: 'on' | 'up' | 'stay', event?: MouseEvent) {
    // It stands over the page until the next one is there.
    if (what === 'up') await goto('/portals').catch(() => {});
    else if (what === 'on' && moment?.next && event) start(moment.next.n, event);
    else moment = null;
  }
</script>

<div class="dr-page dr-portal" bind:this={root}>
  <!-- An each of one, never an {#if}: in async mode its child would read the next view first. -->
  {#each walk.here ? [walk.here] : [] as here (here.contentId)}
    <Practice {walk} practice={here} {course} orgId={props.orgId} calm={moment !== null} atPlace={!byBack} ondone={toggle} {onpath} />
  {:else}
    <Home {walk} {course} orgId={props.orgId} {more} calm={moment !== null} onstart={start} onsee={() => (moment = lastOf(walk.path))} />
  {/each}

  {#each moment ? [moment] : [] as one (one)}
    <Finished
      title={course.title}
      was={one.was}
      now={one.now}
      done={one.done}
      at={one.at}
      stage={one.stage}
      next={one.next}
      onanswer={answer}
    />
  {/each}
  <PathDrawer {walk} {course} bind:open={drawer} {opener} />
  <p class="hid" id="{uid}-say" role="status">{say}</p>
</div>
