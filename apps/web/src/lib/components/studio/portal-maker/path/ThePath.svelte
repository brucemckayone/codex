<!--
  @component ThePath

  The second step: every stage, in the order people walk them, and what is in
  each. Anything is moved by its grip, by the arrow keys on that grip, or by its
  menu, and all three end in the same move (`path-moves.ts`).

  Choosing practices happens beside the path on a computer, so each is seen to
  land. A phone has room for one thing, so there it comes up over it.

  @prop maker  The portal being worked on
  @prop onsee  This stage is worked on now: the page beside goes to it
-->
<script module lang="ts">
  import { SvelteSet } from 'svelte/reactivity';

  /** Which stages are open, by portal. They stay so while another step is worked on. */
  const opened = new Map<string, SvelteSet<string>>();
  /** A longer path is read folded first. */
  const FEW = 4;
  /** Half a second: a menu fades in less than a third of it. */
  const MOST_FRAMES = 30;
</script>

<script lang="ts">
  import type { PortalPiece } from '@codex/shared-types';
  import { flushSync, onDestroy, tick } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import * as Dialog from '$lib/components/ui/Dialog';
  import { XIcon } from '$lib/components/ui/Icon';
  import { toast } from '$lib/components/ui/Toast/toast-store';
  import { romanOf } from '$lib/for-you/portal-path';
  import { reducedMotion } from '$lib/motion/view-transition';
  import { type Box, createCarry, type Lay } from '$lib/portal-maker/carry.svelte';
  import { createChooser } from '$lib/portal-maker/chooser.svelte';
  import { glide } from '$lib/portal-maker/glide';
  import type { Maker } from '$lib/portal-maker/maker.svelte';
  import { cardOf, leftOutBy } from '$lib/portal-maker/page-cards';
  import { unshownOnPath } from '$lib/portal-maker/page-words';
  import { longestStage, minutesIn, type Spot, stageAt } from '$lib/portal-maker/path';
  import { createMoves, stageName } from '$lib/portal-maker/path-moves';
  import { sizeLine } from '$lib/portal-maker/row-words';
  import { hours } from '$lib/portals/hours';
  import * as m from '$paraglide/messages';
  import Chooser from './Chooser.svelte';
  import type { PathKit } from './kit';
  import NextStage from './NextStage.svelte';
  import PieceThumb from './PieceThumb.svelte';
  import Stage from './Stage.svelte';

  interface Props {
    maker: Maker;
    onsee: (n: number) => void;
  }
  const { maker, onsee }: Props = $props();

  // The portal of a maker never changes.
  // svelte-ignore state_referenced_locally
  const { desk, pieces, stagePictures, findPieces, addressOf, id: portal } = maker;

  const stages = $derived(desk.doc.stages);
  function openAtFirst(): SvelteSet<string> {
    const kept = opened.get(portal);
    if (kept) return kept;
    const [first] = desk.doc.stages;
    const set = new SvelteSet(first && desk.doc.stages.length <= FEW ? [first.id] : []);
    opened.set(portal, set);
    return set;
  }
  const open = openAtFirst();

  let root: HTMLElement | undefined = $state();
  let said = $state('');
  let offered: string | null = null;

  // ── What moves is seen to move ──
  const MOVED = ['top', 'strip', 'more', 'row', 'foot', 'next']
    .map((part) => `[data-g=${part}]`)
    .join(', ');
  const around = (change: () => void) => void glide(root, change, { pick: MOVED });
  const FOLDED = { sized: '[data-g=thumb]' };

  function takeOffer(): void {
    if (offered) toast.dismiss(offered);
    offered = null;
  }
  const moves = createMoves({
    desk,
    titleOf: (content) => pieces.named[content]?.title ?? m.portal_maker_path_piece_lost(),
    isClosed(content) {
      const piece = pieces.named[content];
      return !!piece?.published && piece.portalsOnly;
    },
    around,
    say: (words) => {
      said = words;
    },
    offer(words, putBack) {
      takeOffer();
      offered = toast.add({
        title: words,
        variant: 'neutral',
        action: { label: m.portal_maker_bar_undo(), onPress: putBack },
      }).id;
    },
    warn: (words) => void toast.add({ title: words, variant: 'warning' }),
  });

  // ── Carrying by hand ──
  const boxOf = (el: Element): Box => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return { left, top, width, height };
  };
  const all = (el: Element, pick: string) => [...el.querySelectorAll(pick)].map(boxOf);
  function lays(): Lay[] {
    return [...(root?.querySelectorAll<HTMLElement>('[data-stage]') ?? [])].map((el) => {
      const rows = all(el, '[data-row]');
      const along = 'open' in el.dataset ? 'y' : 'x';
      return {
        stage: el.dataset.stage ?? '',
        box: boxOf(el),
        along,
        parts: along === 'y' ? rows : all(el, '[data-piece]'),
        empty: boxOf(el.querySelector('[data-strip], [data-foot]') ?? el),
      };
    });
  }
  const carry = createCarry({
    root: () => root,
    lays,
    top: () => parseFloat(getComputedStyle(root as HTMLElement).getPropertyValue('--maker-top')) || 0,
    drop({ stage, content }, to) {
      if (!content) moves.dropStage(stage, to.gap);
      else if (to.stage) moves.dropPiece({ stage, content }, { stage: to.stage, gap: to.gap });
    },
  });
  const inHand = $derived.by(() => {
    const { what } = carry;
    if (!what) return null;
    const i = stageAt(desk.doc, what.stage);
    const stage = stages[i];
    if (!stage) return null;
    const piece = what.content ? pieces.named[what.content] : null;
    return {
      n: what.content ? null : romanOf(i + 1),
      piece,
      name: what.content ? (piece?.title ?? '') : stageName(stage, i),
    };
  });

  // ── Open and folded ──
  /** A stage in hand is short, and so are all the others while it is. */
  const isOpen = (id: string) => open.has(id) && !(carry.what && !carry.what.content);
  const see = (id: string) => {
    const at = stageAt(desk.doc, id);
    if (at >= 0) onsee(at + 1);
  };
  function fold(id: string): void {
    const one = CSS.escape(id);
    const opens = !open.has(id);
    void glide(
      root,
      () => {
        if (opens) open.add(id);
        else open.delete(id);
      },
      {
        ...FOLDED,
        pick: `[data-stage]:not([data-stage="${one}"]), [data-stage="${one}"] [data-g=thumb], [data-g=next]`,
      }
    );
    if (opens) see(id);
  }
  const allOpen = $derived(stages.every(({ id }) => open.has(id)));
  function foldAll(): void {
    const opens = !allOpen;
    void glide(
      root,
      () => {
        for (const { id } of stages)
          if (opens) open.add(id);
          else open.delete(id);
      },
      { ...FOLDED, pick: '[data-g=thumb], [data-g=top], [data-g=next]' }
    );
  }

  // ── Choosing ──
  const beside = new MediaQuery('(min-width: 64rem)');
  const chooser = createChooser(findPieces);
  let into = $state<string | null>(null);
  let instead = $state<Spot | null>(null);
  let list: ReturnType<typeof Chooser> | undefined = $state();
  let panel: HTMLElement | undefined = $state();
  let from: Element | null = null;
  const target = $derived(into && stageAt(desk.doc, into) >= 0 ? into : (stages[0]?.id ?? null));
  const choosing = $derived(into !== null && target !== null);

  async function choose(stage: string, spot: Spot | null = null): Promise<void> {
    if (into === null) {
      from = document.activeElement;
      void chooser.start();
    }
    into = stage;
    instead = spot;
    if (!spot) open.add(stage);
    see(stage);
    if (!beside.current) return;
    await tick();
    await menuGone();
    list?.focus();
  }
  async function done(): Promise<void> {
    const stage = target;
    into = null;
    instead = null;
    chooser.stop();
    await tick();
    const back = from?.isConnected ? from : root?.querySelector(`[data-choose="${stage}"]`);
    if (back instanceof HTMLElement) back.focus({ preventScroll: true });
  }
  /** Escape closes it from inside. Out on the path, that key is a menu's or a carry's. */
  function onkeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (!panel?.contains(document.activeElement)) return;
    event.preventDefault();
    void done();
  }
  function pick(piece: PortalPiece): void {
    if (!target) return;
    pieces.meet(piece);
    if (instead) {
      moves.swapPiece(instead, piece.id);
      void done();
      return;
    }
    open.add(target);
    moves.choose(piece, target);
    see(target);
  }
  function upload(files: File[]): void {
    if (!target) return;
    open.add(target);
    for (const file of files) {
      const title = pieces.upload(file, target, (name) => {
        said = m.portal_maker_path_said_ready({ title: name });
      });
      said = m.portal_maker_path_said_sending({ title });
    }
    see(target);
  }

  // ── Keys and menus: the cursor goes with what it moved ──
  /**
   * A menu holds the cursor until it has faded out, so a press in one is
   * waited for. A key that is held down finds its grip at once.
   */
  async function menuGone(): Promise<void> {
    for (let frame = 0; frame < MOST_FRAMES; frame += 1) {
      if (!document.querySelector('[role=menu]')) return;
      await new Promise(requestAnimationFrame);
    }
  }
  async function give(to: () => HTMLElement | null | undefined): Promise<void> {
    // At once: what is moved loses the cursor, and the next key is on its way.
    flushSync();
    to()?.focus();
    await menuGone();
    const el = to();
    if (el && el !== document.activeElement) el.focus();
  }
  const follow = (grip: string) =>
    give(() => root?.querySelector<HTMLElement>(`[data-grip="${CSS.escape(grip)}"]`));

  const kit: PathKit = {
    get stages() {
      return stages;
    },
    get inside() {
      return maker.inside > 0;
    },
    get longest() {
      return longestStage(desk.doc, pieces.named);
    },
    moves,
    pieces,
    pictures: stagePictures,
    addressOf,
    carry,
    isOpen,
    fold,
    choose: (stage) => void choose(stage),
    swap: (spot) => void choose(spot.stage, spot),
    step(spot, by) {
      const now = moves.stepPiece(spot, by);
      if (!now) return;
      if (now.stage !== spot.stage) open.add(now.stage);
      void follow(`${now.stage} ${now.content}`);
    },
    shift(stage, by) {
      moves.shiftStage(stage, by);
      void follow(stage);
    },
    addAfter(stage) {
      const [id] = moves.add([''], stage);
      if (!id) return;
      open.add(id);
      void give(() =>
        root?.querySelector<HTMLElement>(`[data-stage="${CSS.escape(id)}"] textarea`)
      );
    },
    async publish(content) {
      if (!(await pieces.publish(content))) return;
      said = m.portal_maker_path_said_published({ title: pieces.named[content]?.title ?? '' });
    },
  };

  /** Some pages have no room for all of it past so many stages. */
  const unshown = $derived(
    unshownOnPath(leftOutBy(cardOf(maker.shown.page), desk.doc))
  );
  const sum = $derived.by(() => {
    if (!stages.length) return m.portal_maker_path_none();
    const minutes = stages.map((stage) => minutesIn(stage, pieces.named));
    const size = sizeLine({
      minutes,
      practices: stages.reduce((count, stage) => count + stage.practices.length, 0),
    });
    const length = minutes.reduce((total, one) => total + one, 0);
    return length
      ? m.portal_maker_path_sum_long({ size, length: hours(length) })
      : m.portal_maker_path_sum({ size });
  });

  /** A stage was pressed on the page beside: open it here, with the cursor in its name. */
  export async function show(n: number): Promise<void> {
    const stage = stages[n - 1];
    if (!stage) return;
    open.add(stage.id);
    await tick();
    const el = root?.querySelector<HTMLElement>(`[data-stage="${CSS.escape(stage.id)}"]`);
    el?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'instant' : 'smooth' });
    el?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true });
  }

  onDestroy(() => {
    carry.stop();
    chooser.stop();
    takeOffer();
  });
</script>

<svelte:window {onkeydown} />

{#snippet pieceList()}
  {#if target}
    <Chooser
      bind:this={list}
      {chooser}
      {portal}
      {stages}
      into={target}
      instead={instead?.content ?? null}
      oninto={(stage) => {
        into = stage;
        see(stage);
      }}
      onpick={pick}
      onupload={upload}
    />
  {/if}
{/snippet}

<div class="path" bind:this={root} data-carrying={carry.what ? '' : undefined}>
  <div class="path__top">
    <p>{[sum, unshown].filter(Boolean).join(' ')}</p>
    {#if stages.length > 1}
      <button type="button" onclick={foldAll}>
        {allOpen ? m.portal_maker_path_fold_all() : m.portal_maker_path_open_all()}
      </button>
    {/if}
  </div>
  <div class="path__in">
    <ol class="path__stages" class:none={!stages.length}>
      {#each stages as stage, i (stage.id)}
        <Stage {kit} {stage} {i} onsee={() => onsee(i + 1)} />
      {/each}
    </ol>
    <NextStage {portal} count={stages.length} onadd={(names) => {
      moves.add(names);
      onsee(stages.length);
    }} />
  </div>
  <p class="sr-only" aria-live="polite">{said}</p>
</div>

{#if inHand}
  <div class="hand" aria-hidden="true">
    {#if carry.to}
      {@const { mark, fills } = carry.to}
      <span
        class="hand__mark"
        data-fills={fills ? '' : undefined}
        style:left="{mark.left}px"
        style:top="{mark.top}px"
        style:width="{mark.width}px"
        style:height="{mark.height}px"
      ></span>
    {/if}
    <span class="hand__it" style:transform="translate({carry.at.x + 14}px, {carry.at.y - 22}px)">
      {#if inHand.n}
        <i>{inHand.n}</i>
      {:else}
        <span class="hand__pic">
          <PieceThumb
            picture={inHand.piece?.picture ?? null}
            kind={inHand.piece?.kind ?? 'video'}
          />
        </span>
      {/if}
      <b>{inHand.name}</b>
    </span>
  </div>
{/if}

{#if beside.current}
  {#if choosing}
    <!-- No modal: the path beside it goes on being worked on. -->
    <section class="beside" bind:this={panel} aria-labelledby="portal-choose">
      <header>
        <h2 id="portal-choose">
          {instead
            ? m.portal_maker_choose_swap({
                title: pieces.named[instead.content]?.title ?? m.portal_maker_path_piece_lost(),
              })
            : m.portal_maker_choose_title()}
        </h2>
        <button type="button" aria-label={m.portal_maker_choose_close()} onclick={() => void done()}>
          <XIcon size={20} />
        </button>
      </header>
      {@render pieceList()}
    </section>
  {/if}
{:else}
  <Dialog.Root open={choosing} onOpenChange={(now) => !now && void done()}>
    <Dialog.Content variant="drawer" floating sheet surface="elevated">
      <Dialog.Header>
        <Dialog.Title class="path-choose-title">
          {instead
            ? m.portal_maker_choose_swap({
                title: pieces.named[instead.content]?.title ?? m.portal_maker_path_piece_lost(),
              })
            : m.portal_maker_choose_title()}
        </Dialog.Title>
      </Dialog.Header>
      <Dialog.Body>{@render pieceList()}</Dialog.Body>
    </Dialog.Content>
  </Dialog.Root>
{/if}

<style>
  .path__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    min-height: var(--space-11);
  }

  .path__top p {
    margin: 0;
    color: var(--color-text-secondary);
  }

  .path__top button {
    flex: none;
    min-height: var(--space-11);
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-decoration: underline;
    text-underline-offset: 0.2em;
    cursor: pointer;
  }

  /* What is in it is laid out by the room the path has, not by the window. */
  .path__in {
    container: path / inline-size;
  }

  .path[data-carrying] {
    user-select: none;
  }

  .path__stages {
    position: relative;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* The line people walk along, from number to number. */
  .path__stages:not(.none)::before {
    content: '';
    position: absolute;
    top: var(--space-8);
    bottom: calc(-1 * var(--space-8));
    left: calc(var(--space-9) / 2);
    width: var(--border-width);
    background-color: var(--color-border-strong);
  }

  .hand {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    cursor: grabbing;
  }

  .hand__mark {
    position: absolute;
    border-radius: var(--radius-full);
    background-color: var(--color-interactive);
  }

  .hand__mark[data-fills] {
    border: var(--border-width-thick) solid var(--color-interactive);
    border-radius: var(--radius-md);
    background-color: color-mix(in oklab, var(--color-interactive) 14%, transparent);
  }

  .hand__it {
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    max-width: 20rem;
    padding: var(--space-1-5) var(--space-4) var(--space-1-5) var(--space-1-5);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
    box-shadow: var(--shadow-lg);
    color: var(--color-text);
    font-family: var(--font-heading);
  }

  .hand__it i {
    min-width: var(--space-8);
    font-style: normal;
    text-align: center;
  }

  .hand__it b {
    overflow: hidden;
    font-weight: var(--font-semibold);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hand__pic {
    flex: none;
    width: var(--space-14);
    height: var(--space-9);
  }

  /* Over the page beside, and as wide as it, so none of the path is covered. */
  .beside {
    position: fixed;
    inset: var(--maker-top, 0px) 0 0 auto;
    z-index: 2;
    width: calc(clamp(20rem, 31vw, 27rem) + var(--space-6) + var(--space-4));
    padding: 0 var(--space-6) var(--space-10) var(--space-5);
    overflow-y: auto;
    overscroll-behavior: contain;
    border-inline-start: var(--border-width) var(--border-style) var(--color-border);
    background-color: var(--color-surface);
  }

  .beside header {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-block: var(--space-3);
    background-color: var(--color-surface);
  }

  .beside h2 {
    margin: 0;
    font-size: var(--text-lg);
    color: var(--color-text);
    overflow-wrap: anywhere;
  }

  .beside header button {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--space-11);
    height: var(--space-11);
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    cursor: pointer;
  }

  .beside header button:hover {
    background-color: var(--color-surface-secondary);
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* The panel is drawn outside this too. */
  :global(.path-choose-title.path-choose-title) {
    /* Twice, over the space's own colour for headings: this is a tool's. */
    color: var(--color-text);
  }

  /* As large as a finger. */
  :global(.path-press) {
    min-height: var(--space-11);
  }

  /* A menu is drawn at the end of the page, outside this. */
  :global(.row-actions-menu .path-menu-two) {
    display: grid;
  }

  :global(.row-actions-menu .path-menu-two small) {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  :global(.row-actions-menu .path-menu-long) {
    max-width: 18rem;
    max-height: 14rem;
    overflow-y: auto;
  }

  @container path (min-width: 34rem) {
    .path__stages:not(.none)::before {
      left: calc(var(--space-11) / 2);
    }
  }
</style>
