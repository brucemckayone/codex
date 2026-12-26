<!--
  @component One practice, inside its portal. At the left the rings, small,
  and the path; on a phone that is a drawer, opened from the line over the
  practice. Then what plays or is read, one button to say it is done, and the
  way before and after it. What it is about stands over a read, and under what
  plays: that has the screen first.

  "I have done this" is there for any practice, in any order, and pressing it
  again takes it back. The way on goes to what is not done yet, and becomes
  the button once this one is.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { type InsidePractice, stageName } from '$lib/portals/inside/model';
  import type { Walk } from '$lib/portals/inside/walk.svelte';
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import type { InsidePracticePart, InsideRead } from '$lib/portals/inside/types';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Rings from '../parts/Rings.svelte';
  import LiveRings from './LiveRings.svelte';
  import PathList from './PathList.svelte';
  import PracticeStage from './PracticeStage.svelte';
  import { keepsPlace } from './stood';
  import { kindWords, onwardFrom, ringsOf } from './words';

  interface Props {
    walk: Walk;
    practice: InsidePractice;
    course: { id: string; title: string };
    orgId: string | null;
    calm: boolean;
    /** A read opens where they were in it. */
    atPlace: boolean;
    ondone: (n: number) => void;
    /** On a phone the path is a drawer, over the page and not in it. */
    onpath: (opener: HTMLElement) => void;
  }

  const { walk, practice: x, course, orgId, calm, atPlace, ondone, onpath }: Props = $props();
  const uid = $props.id();

  const path = $derived(walk.path);
  const part = $derived(walk.part);
  const stage = $derived(path.stages[x.stage]);
  const done = $derived(x.state === 'done');
  const at = $derived(part?.n === x.n ? part.pct / 100 : 0);
  const home = { kind: 'home' } as const;
  /**
   * Where they are, as it is said over it. A read moves as it is scrolled, so
   * over one it says where they came in: a line that grew would push the words
   * from under their eyes.
   */
  let saidOf: typeof walk.read | undefined;
  let said: typeof part = null;
  const place = $derived.by(() => {
    if (x.kind !== 'article' || done) return part;
    // Once for each answer: as it opens, and as its part comes.
    if (saidOf !== walk.read) {
      saidOf = walk.read;
      said = untrack(() => part);
    }
    return said;
  });
  const what = $derived(kindWords(x, place));

  // Its own words and its topics come with its part. One not read says so in its place, below.
  type Read = InsideRead<InsidePracticePart>;
  const topicsOf = (read: Read) => (read.ok ? (read.value.topics ?? []) : []);
  const aboutOf = (read: Read) =>
    (read.ok && read.value.description ? read.value.description : '').split(/\n{2,}/).filter((words) => words.trim());

  const welcome = $derived(
    walk.back === null || done
      ? null
      : place?.n === x.n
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
</script>

{#snippet about()}
  <Awaits value={walk.read ?? PENDING}>
    {#snippet waiting()}{#if x.kind === 'article'}<p class="pa-d" aria-hidden="true"><Skeleton words={90} /></p>{/if}{/snippet}
    {#snippet children(read)}{#each aboutOf(read) as words, i (i)}<p class="pa-d">{words}</p>{/each}{/snippet}
  </Awaits>
{/snippet}

<article class="pa dr-wrap" data-kind={x.kind} aria-labelledby="{uid}-h">
  <aside class="pa-s" aria-label={course.title} {@attach keepsPlace(course.id)}>
    <a class="pa-t" href={walk.hrefOf(home)} onclick={(event) => walk.go(home, event)}>
      <div class="pa-rings" data-travels="drawing:portal/{course.id}">
        <LiveRings stages={ringsOf(path)} width={200} names={false} next={done ? (path.next ? path.next.n + 1 : null) : x.n + 1} {at} {calm} />
      </div>
      <b data-travels="words:portal/{course.id}"><span class="ink-under">{course.title}</span></b>
      <span class="pa-c">{count}</span>
    </a>
    <nav aria-label={m.drawn_inside_path()}><PathList {path} {part} here={x.n} hrefOf={walk.hrefOf} onGo={walk.go} /></nav>
  </aside>

  <div class="pa-m">
    <button class="pa-o" type="button" aria-haspopup="dialog" onclick={(event) => onpath(event.currentTarget)}>
      <Rings stages={ringsOf(path)} width={48} travels="drawing:portal/{course.id}" />
      <span><b data-travels="words:portal/{course.id}">{course.title}</b>{m.drawn_inside_practice_of({ n: String(x.n + 1), total: String(path.total) })}</span>
      <Icon name="right" />
    </button>

    <header class="pa-h">
      <p class="pa-in"><b>{stageName(stage)}.</b>{#if stage.gloss}{' '}{stage.gloss}{/if}</p>
      {#if welcome}<p class="pa-w">{welcome}</p>{/if}
      <h1 id="{uid}-h" tabindex="-1" data-travels="words:practice/{x.contentId}">{x.title}</h1>
      <p class="pa-k">
        <Awaits value={walk.read ?? PENDING} as="span">
          {#snippet waiting()}{what}{/snippet}
          {#snippet children(read)}
            {#each topicsOf(read) as topic, i (topic.slug)}{i > 0 ? ', ' : `${m.drawn_piece_what({ what })} `}<a class="ink-under" href="/topics/{encodeURIComponent(topic.slug)}">{topic.name}</a>{:else}{what}{/each}{topicsOf(read).length > 0 ? '.' : ''}
          {/snippet}
        </Awaits>
      </p>
      {#if walk.about?.byMembership && orgId}<PayLine {orgId} where="piece" />{/if}
    </header>

    {#if x.kind === 'article'}{@render about()}{/if}
    <div class="pa-st">
      <PracticeStage practice={x} {atPlace} read={walk.read} title={course.title} href={walk.hrefOf(walk.view)} onagain={walk.readAgain} onread={() => (ready = true)} />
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
    {#if x.kind !== 'article'}{@render about()}{/if}
  </div>
</article>
