<!--
  @component More than one portal of theirs: a row of their names over one
  dark band at a time. Press a name, swipe the band, or use the arrows or the
  keys: all of them move the band, and the pen line under the names goes
  exactly as far as the band has gone, never after it (the owner: "slide the
  slider… or have them meet smoothly").

  Only the band in view and the one on each side of it are drawn, so twelve
  portals weigh no more than three. To one further off, what is between steps
  out of the way, so it is one slide and not five.

  Come Back to, it shows the one that was in view (`./left-at`).
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import type { ForYouPortal } from '$lib/for-you/types';
  import * as m from '$paraglide/messages';
  import type { Closed } from '../closed';
  import { clamp, mix } from '../draw/pen';
  import { leftAt, tellsWhere } from './left-at';
  import PortalBand from './PortalBand.svelte';
  import PortalRings from './PortalRings.svelte';

  interface Props {
    cards: readonly ForYouPortal[];
    hrefOf: (card: ForYouPortal) => string;
    /** How far they are in a portal's next practice, 0 to 1. */
    atOf: (card: ForYouPortal) => number;
    /** What one says when it is closed to them now (`../closed`). Never left out. */
    closedOf: (card: ForYouPortal) => Closed | null;
    /** The one in view, for the heading's arrows. */
    index?: number;
  }

  let { cards, hrefOf, atOf, closedOf, index = $bindable(0) }: Props = $props();
  const uid = $props.id();
  const last = $derived(cards.length - 1);

  let names = $state<HTMLDivElement>();
  let slide = $state<HTMLDivElement>();
  const tabs = $state<(HTMLButtonElement | undefined)[]>([]);
  const panels = $state<(HTMLDivElement | undefined)[]>([]);

  /** A slide to one further off than the next: from, to, and what is hidden between. */
  let jump = $state<{ from: number; to: number } | null>(null);
  /** Bands drawn so far: the one in view and its neighbours, and those kept. */
  let drawn = $state<readonly number[]>([0, 1]);
  let line = $state({ left: 0, width: 0 });
  let height = $state<number | null>(null);
  let edges = $state({ before: false, after: false });

  const isDrawn = (i: number) => drawn.includes(i);
  function need(...wanted: number[]) {
    const more = wanted.filter((i) => i >= 0 && i <= last && !drawn.includes(i));
    if (more.length > 0) drawn = [...drawn, ...more];
  }
  const between = (i: number) =>
    !!jump && i > Math.min(jump.from, jump.to) && i < Math.max(jump.from, jump.to);

  const wide = () => slide?.clientWidth || 1;

  /** Where the slide is, in bands: 1.5 is half way from the second to the third. */
  function where(): number {
    const x = (slide?.scrollLeft ?? 0) / wide();
    if (!jump) return clamp(x, 0, last);
    const { from, to } = jump;
    return to > from
      ? mix(from, to, clamp(x - from))
      : mix(to, from, clamp(x - to));
  }

  let frame = 0;
  function follow() {
    frame = 0;
    if (!names || !slide) return;
    const x = where();
    const a = jump ? Math.min(jump.from, jump.to) : Math.floor(x);
    const b = jump ? Math.max(jump.from, jump.to) : Math.min(last, a + 1);
    const t = b > a ? (x - a) / (b - a) : 0;
    if (t > 0) need(a, b);
    if (!jump && Math.round(x) !== index) index = Math.round(x);
    const tall = (i: number) => (isDrawn(i) ? (panels[i]?.offsetHeight ?? 0) : 0);
    const from = tall(a) || tall(b);
    height = from ? mix(from, tall(b) || from, t) : null;
    const A = tabs[a];
    const B = tabs[b];
    if (!A || !B) return;
    const left = mix(A.offsetLeft, B.offsetLeft, t);
    const width = mix(A.offsetWidth, B.offsetWidth, t);
    line = { left, width };
    // The row of names goes along so the line stays in the middle, while it can.
    const most = names.scrollWidth - names.clientWidth;
    if (most > 1) names.scrollLeft = clamp(left + width / 2 - names.clientWidth / 2, 0, most);
    edge();
  }
  function edge() {
    if (!names) return;
    const most = names.scrollWidth - names.clientWidth;
    edges = { before: names.scrollLeft > 4, after: most - names.scrollLeft > 4 };
  }
  const soon = () => {
    frame ||= requestAnimationFrame(follow);
  };

  /** At rest: the bands that stepped aside come back, and the neighbours are drawn. */
  async function settle() {
    if (!slide) return;
    const x = slide.scrollLeft / wide();
    if (Math.abs(x - Math.round(x)) > 0.02) return; // still held
    if (jump) {
      const { from, to } = jump;
      const there = Math.abs(x - (to > from ? from + 1 : to)) < 0.5;
      const on = there ? to : from;
      jump = null;
      await tick();
      slide.scrollTo({ left: on * wide(), behavior: 'instant' });
      index = on;
    } else index = Math.round(x);
    need(index - 1, index, index + 1);
    await tick();
    follow();
  }

  let resting: ReturnType<typeof setTimeout> | undefined;
  function slid() {
    soon();
    clearTimeout(resting);
    resting = setTimeout(() => void settle(), 130);
  }

  /** To a band: a name, an arrow or a key asked. */
  export async function go(to: number, focus = false) {
    const target = clamp(to, 0, last);
    if (!slide) return;
    if (jump) {
      // Asked again on the way: it is there at once, and goes on from there.
      const on = jump.to;
      jump = null;
      await tick();
      slide.scrollTo({ left: on * wide(), behavior: 'instant' });
      index = on;
    }
    const from = index;
    if (focus) tabs[target]?.focus({ preventScroll: true });
    if (target === from) return;
    need(target);
    await tick();
    if (reducedMotion()) {
      slide.scrollTo({ left: target * wide(), behavior: 'instant' });
      return settle();
    }
    if (Math.abs(target - from) > 1) {
      jump = { from, to: target };
      await tick();
      slide.scrollTo({ left: (target > from ? from : target + 1) * wide(), behavior: 'instant' });
    }
    index = target;
    slide.scrollTo({
      left: (jump && target > from ? from + 1 : target) * wide(),
      behavior: 'smooth',
    });
  }

  function keys(event: KeyboardEvent, i: number) {
    const to = {
      ArrowRight: (i + 1) % cards.length,
      ArrowLeft: (i - 1 + cards.length) % cards.length,
      Home: 0,
      End: last,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    void go(to, true);
  }

  // The one that was in view as they left, before any of it is painted.
  const DECK = 'deck';
  $effect(() => tellsWhere(DECK, () => (index > 0 ? (cards[index]?.pageId ?? null) : null)));
  let placed = false;
  $effect(() => {
    if (placed || !slide || cards.length === 0) return;
    placed = true;
    const was = leftAt<string>(DECK);
    const at = was === null ? 0 : cards.findIndex(({ pageId }) => pageId === was);
    if (at < 1) return;
    untrack(() => need(at - 1, at, at + 1));
    index = at;
    slide.scrollTo({ left: at * wide(), behavior: 'instant' });
    void tick().then(follow);
  });

  // Its box changed: the window, the text, a stage opened under a band.
  $effect(() => {
    if (!slide || !names) return;
    let was = wide();
    const watch = new ResizeObserver(() => {
      const now = wide();
      if (now !== was) {
        was = now;
        if (!jump) slide?.scrollTo({ left: index * now, behavior: 'instant' });
      }
      soon();
    });
    watch.observe(slide);
    watch.observe(names);
    for (const i of drawn) {
      const band = panels[i]?.firstElementChild;
      if (band) watch.observe(band);
    }
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      frame = 0;
    };
  });

  function howFar(card: ForYouPortal): string {
    const closed = closedOf(card);
    if (closed) return closed.short;
    if (card.status === 'completed') return m.for_you_portal_finished();
    if (card.status === 'not-started') return m.for_you_portal_not_started();
    return m.drawn_stage_some({ done: String(card.completedPractices), total: String(card.totalPractices) });
  }
</script>

<div class="pd">
  <div
    class="pd__n"
    role="tablist"
    aria-label={m.for_you_portals_title()}
    data-back={edges.before ? '' : undefined}
    data-on={edges.after ? '' : undefined}
    bind:this={names}
    onscroll={edge}
  >
    {#each cards as card, i (card.pageId)}
      <button
        class="pd__b"
        type="button"
        role="tab"
        id="{uid}-n{i}"
        aria-controls="{uid}-c{i}"
        aria-selected={i === index}
        tabindex={i === index ? 0 : -1}
        bind:this={tabs[i]}
        onclick={() => void go(i)}
        onkeydown={(event) => keys(event, i)}
      >
        {#if card.path && card.path.total > 0}<PortalRings path={card.path} width={44} />{/if}
        <span><b>{card.title}</b><span>{howFar(card)}</span></span>
      </button>
    {/each}
    <i class="pd__on" aria-hidden="true" style:translate="{line.left}px" style:width="{line.width}px"></i>
  </div>
  <div class="pd__s" bind:this={slide} onscroll={slid} style:height={height ? `${height}px` : undefined}>
    {#each cards as card, i (card.pageId)}
      <div
        class="pd__c"
        role="tabpanel"
        id="{uid}-c{i}"
        aria-labelledby="{uid}-n{i}"
        inert={i !== index}
        hidden={between(i)}
        bind:this={panels[i]}
      >
        {#if isDrawn(i)}<PortalBand {card} href={hrefOf(card)} at={atOf(card)} eager={i === 0} closed={closedOf(card)} />{/if}
      </div>
    {/each}
  </div>
</div>
