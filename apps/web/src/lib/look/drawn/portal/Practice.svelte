<!--
  @component One practice, inside its portal. At the left the rings, small,
  and the path; on a phone that is a drawer, opened from the line over the
  practice. Then what plays or is read, one button to say it is done, and the
  way before and after it.

  "I have done this" is there for any practice, in any order, and pressing it
  again takes it back. The way on goes to what is not done yet, and becomes
  the button once this one is.
-->
<script lang="ts">
  import { type InsidePractice, type InsideView, stageName } from '$lib/portals/inside/model';
  import type { Walk } from '$lib/portals/inside/walk.svelte';
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import * as Dialog from '$lib/components/ui/Dialog';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Rings from '../parts/Rings.svelte';
  import LiveRings from './LiveRings.svelte';
  import PathList from './PathList.svelte';
  import PracticeStage from './PracticeStage.svelte';
  import { kindWords, onwardFrom, ringsOf } from './words';

  interface Props {
    walk: Walk;
    practice: InsidePractice;
    course: { id: string; title: string };
    orgId: string | null;
    calm: boolean;
    ondone: (n: number) => void;
  }

  const { walk, practice: x, course, orgId, calm, ondone }: Props = $props();
  const uid = $props.id();

  const path = $derived(walk.path);
  const part = $derived(walk.part);
  const stage = $derived(path.stages[x.stage]);
  const done = $derived(x.state === 'done');
  const at = $derived(part?.n === x.n ? part.pct / 100 : 0);
  const home = { kind: 'home' } as const;

  const welcome = $derived(
    walk.back === null || done
      ? null
      : part?.n === x.n
        ? m.drawn_inside_welcome_part()
        : x.state === 'next'
          ? m.drawn_inside_welcome()
          : null
  );
  const count = $derived(
    path.finished
      ? m.drawn_inside_finished()
      : m.drawn_inside_count({ done: String(path.done), total: String(path.total) })
  );

  /** They have read to its last line. The button lights; the page is not taken from them. */
  let ready = $state(false);

  // ── Before and next ──
  const before = $derived(path.list[x.n - 1] ?? null);
  const after = $derived.by(() => {
    const onward = onwardFrom(path, x.n);
    return done ? onward : (path.list[x.n + 1] ?? onward);
  });
  const late = $derived(!!after && after.n < x.n);
  /** The one before is also the one still to do: said once. */
  const same = $derived(late && after?.n === before?.n && !done);
  const afterWords = $derived.by(() => {
    if (!after) return '';
    const there = stageName(path.stages[after.stage]);
    if (after.stage === x.stage) return late ? m.drawn_inside_still() : m.drawn_inside_next();
    return late ? m.drawn_inside_still_in({ stage: there }) : m.drawn_inside_next_in({ stage: there });
  });

  // ── The path, on a phone: a drawer, from the left ──
  let drawer = $state(false);
  let opener = $state<HTMLElement>();
  /** Gone somewhere: the place they went has the focus, not the button that opened this. */
  let went = false;
  function leaveBy(view: InsideView, event: MouseEvent) {
    walk.go(view, event);
    // One opened in another tab leaves this one as it was.
    if (!event.defaultPrevented) return;
    went = view.kind === 'home' || view.n !== x.n;
    drawer = false;
  }
  /** The one they are at is in the middle of it. */
  function middle(node: HTMLElement) {
    const here = node.querySelector<HTMLElement>('[aria-current]');
    if (!here) return;
    const by = here.getBoundingClientRect().top - node.getBoundingClientRect().top;
    node.scrollTop = by - (node.clientHeight - here.offsetHeight) / 2;
  }

  /** The one on screen is in sight in the list beside it. */
  function sight(node: HTMLElement) {
    const here = node.querySelector('[aria-current]')?.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    if (here && here.bottom > box.top + node.clientHeight - 60) {
      node.scrollTop = Math.max(0, here.top - box.top - node.clientHeight * 0.45);
    }
  }
</script>

{#snippet list(onGo: (view: InsideView, event: MouseEvent) => void)}
  <PathList {path} {part} here={x.n} hrefOf={walk.hrefOf} {onGo} />
{/snippet}

<article class="pa dr-wrap" data-kind={x.kind} aria-labelledby="{uid}-h">
  <aside class="pa-s" aria-label={course.title} {@attach sight}>
    <a class="pa-t" href={walk.hrefOf(home)} onclick={(event) => walk.go(home, event)}>
      <div class="pa-rings" data-travels="drawing:portal/{course.id}">
        <LiveRings stages={ringsOf(path)} width={200} names={false} next={done ? (path.next ? path.next.n + 1 : null) : x.n + 1} {at} {calm} />
      </div>
      <b data-travels="words:portal/{course.id}"><span class="ink-under">{course.title}</span></b>
      <span class="pa-c">{count}</span>
    </a>
    <nav aria-label={m.drawn_inside_path()}>{@render list(walk.go)}</nav>
  </aside>

  <div class="pa-m">
    <button class="pa-o" type="button" aria-haspopup="dialog" bind:this={opener} onclick={() => (drawer = true)}>
      <Rings stages={ringsOf(path)} width={48} travels="drawing:portal/{course.id}" />
      <span><b data-travels="words:portal/{course.id}">{course.title}</b>{m.drawn_inside_practice_of({ n: String(x.n + 1), total: String(path.total) })}</span>
      <Icon name="right" />
    </button>

    <header class="pa-h">
      <p class="pa-in"><b>{stageName(stage)}.</b>{#if stage.gloss}{' '}{stage.gloss}{/if}</p>
      {#if welcome}<p class="pa-w">{welcome}</p>{/if}
      <h1 id="{uid}-h" tabindex="-1" data-travels="words:practice/{x.contentId}">{x.title}</h1>
      <p class="pa-k">{kindWords(x, part)}</p>
      {#if walk.about?.byMembership && orgId}<PayLine {orgId} where="piece" />{/if}
    </header>

    <div class="pa-st">
      <PracticeStage practice={x} read={walk.read} title={course.title} href={walk.hrefOf(walk.view)} onagain={walk.readAgain} onread={() => (ready = true)} />
    </div>

    <footer class="pa-f">
      <button class="pa-x" type="button" aria-pressed={done} data-ready={ready && !done ? '' : undefined} onclick={() => ondone(x.n)}>
        <Icon name="check" /><span>{done ? m.drawn_inside_ticked() : m.drawn_inside_tick()}</span>
      </button>
      <nav class="pa-v" aria-label={m.drawn_inside_ways()}>
        {#if before}
          {@const view = { kind: 'practice', n: before.n } as const}
          <a href={walk.hrefOf(view)} onclick={(event) => walk.go(view, event)}>
            <Icon name="left" /><span><small>{same ? m.drawn_inside_still() : m.drawn_inside_before()}</small><b>{before.title}</b></span>
          </a>
        {/if}
        {#if after && !same}
          {@const view = { kind: 'practice', n: after.n } as const}
          <a href={walk.hrefOf(view)} data-on data-main={done ? '' : undefined} onclick={(event) => walk.go(view, event)}>
            <span><small>{afterWords}</small><b>{after.title}</b></span><Icon name="right" />
          </a>
        {:else if !after}
          <a href={walk.hrefOf(home)} data-on data-main={done ? '' : undefined} onclick={(event) => walk.go(home, event)}>
            <span>
              <small>{path.finished ? m.drawn_inside_all_done({ count: String(path.total) }) : m.drawn_inside_the_portal()}</small>
              <b>{m.drawn_inside_back_to({ title: course.title })}</b>
            </span>
            <Icon name="right" />
          </a>
        {/if}
      </nav>
    </footer>
  </div>

  <Dialog.Root bind:open={drawer} closeFocus={() => (went ? null : opener)}>
    <Dialog.Content variant="drawer" side="left" maxWidth="min(23rem, 100vw - 3rem)" flush edge={false} closeButton={false} surface="base" overlay="dark">
      <Dialog.Header><Dialog.Title class="sr-only">{m.drawn_inside_path()}</Dialog.Title></Dialog.Header>
      <Dialog.Body>
        <div class="pa-dr dr-over in-dark">
          <div class="pa-dr__s" {@attach middle}>
            <div class="pa-dr__h">
              <a href={walk.hrefOf(home)} onclickcapture={(event) => leaveBy(home, event)}>{course.title}</a>
              <button type="button" aria-label={m.common_close()} onclick={() => (drawer = false)}><Icon name="close" /></button>
            </div>
            <nav aria-label={m.drawn_inside_path()}>{@render list(leaveBy)}</nav>
          </div>
        </div>
      </Dialog.Body>
    </Dialog.Content>
  </Dialog.Root>
</article>
