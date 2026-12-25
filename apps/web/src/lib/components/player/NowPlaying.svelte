<!--
  @component NowPlaying

  The small player where it joins the frame (Codex-4mxee.8.2; prototype H,
  kit/morph.js `fuseSeg`, kit/side.js `nowHtml`, kit/morph.css `#player[data-pip='dock']`).
  Drawn by the frame, not floated over it:

    seg   a phone's dock on Watch, Listen and Read (pdock=fuse): the cover in
          a ring of how far it has got, and play; Watch, Listen and Read
          follow in the same shape.
    slot  a phone's dock elsewhere: the dock's slot (on top while it is
          open, in its gap once shrunk), a glass pill.
    bar   the desktop's action bar: Now playing after the page's tools, with
          Up next.

  A tap on the cover or the words opens the piece; a flick up (or Arrow Up)
  lifts it out of the dock into a corner (GlobalPlayer).
-->
<script lang="ts">
  import { clock } from '$lib/utils/format';
  import { goto } from '$app/navigation';
  import { ListPlayIcon, PauseIcon, PlayIcon, XIcon } from '$lib/components/ui/Icon';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { player } from './global-player.svelte';
  import { pipMove, pipSpots } from './pip';
  import { refusalWord } from './refusal';

  interface Props {
    variant: 'seg' | 'slot' | 'bar';
    /** The dock is shrunk: the slot pill drops its time and Stop. */
    compact?: boolean;
    /** Below 1024 (the phone's frame): where a lift out of the dock goes. */
    narrow?: boolean;
  }

  const { variant, compact = false, narrow = true }: Props = $props();

  const pct = $derived(
    player.duration > 0 ? Math.min(100, (player.time / player.duration) * 100) : 0
  );
  function open() {
    if (player.piece) void goto(player.piece.href);
  }

  /** Out of the dock, into the corner above it (or top right). */
  function lift() {
    player.spot = pipMove('dock', 'ArrowUp', pipSpots({ narrow, docks: true }));
  }

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowUp') return;
    e.preventDefault();
    lift();
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('.gp[data-show] .gp__open--pic, .gp[data-show] .gp__words')?.focus();
    });
  }

  /* A flick up on the cover lifts it out (a tap still opens it). */
  let down: { id: number; y: number; x: number } | null = null;
  let flicked = false;
  function onDown(e: PointerEvent) {
    down = { id: e.pointerId, x: e.clientX, y: e.clientY };
    flicked = false;
  }
  function onMove(e: PointerEvent) {
    if (!down || e.pointerId !== down.id || flicked) return;
    if (down.y - e.clientY > 24 && Math.abs(e.clientX - down.x) < 40) {
      flicked = true;
      lift();
    }
  }
  function onClick(e: MouseEvent) {
    if (flicked) {
      e.preventDefault();
      flicked = false;
      return;
    }
    open();
  }
</script>

{#each player.piece ? [player.piece] : [] as piece (piece.id)}
  {@const art = piece.poster}
  {@const sub = player.refusal ? refusalWord(player.refusal) : player.loading ? 'Loading…' : piece.line}
  {#if variant === 'slot'}
    <div class="np np--slot" data-now-playing data-compact={compact ? '' : undefined} style:--pl-pct="{pct}%">
      {#if art}<img class="np__art" src={getThumbnailUrl(art, 'sm')} alt="" />{:else}<span class="np__art" data-blank></span>{/if}
      <button
        type="button"
        class="np__words"
        data-pl="open"
        aria-label="Open {piece.title}, {player.paused ? 'paused' : 'playing'}. Arrow up lifts it out."
        onclick={onClick}
        onkeydown={onKey}
        onpointerdown={onDown}
        onpointermove={onMove}
      >
        <b>{piece.title}</b><span>{sub}</span>
      </button>
      <span class="np__time" aria-hidden="true">{clock(Math.round(player.time))} of {clock(Math.round(player.duration))}</span>
      <button type="button" class="np__btn" data-pl="toggle" aria-label={player.paused ? 'Play' : 'Pause'} onclick={() => player.toggle()}>
        {#if player.paused}<PlayIcon fill="currentColor" />{:else}<PauseIcon fill="currentColor" />{/if}
      </button>
      <button type="button" class="np__btn np__stop" data-pl="stop" aria-label="Stop" onclick={() => player.close()}>
        <XIcon />
      </button>
      <i class="np__line" aria-hidden="true"><b style:inline-size="{pct}%"></b></i>
    </div>
  {:else}
    <span class={['np', `np--${variant}`]} data-now-playing style:--pl-pct="{pct}%">
      <button
        type="button"
        class="np__open"
        data-pl="open"
        aria-label="Open {piece.title}, {player.paused ? 'paused' : 'playing'}. Arrow up lifts it out."
        onclick={onClick}
        onkeydown={onKey}
        onpointerdown={onDown}
        onpointermove={onMove}
      >
        <span class="np__disc">
          {#if art}<img src={getThumbnailUrl(art, 'sm')} alt="" />{:else}<span data-blank></span>{/if}
        </span>
        {#if variant === 'bar'}
          <span class="np__words" aria-hidden="true"><b>{piece.title}</b><span>{sub}</span></span>
        {/if}
      </button>
      <button type="button" class="np__play" data-pl="toggle" aria-label={player.paused ? 'Play' : 'Pause'} onclick={() => player.toggle()}>
        {#if player.paused}<PlayIcon fill="currentColor" />{:else}<PauseIcon fill="currentColor" />{/if}
      </button>
      {#if variant === 'bar' && player.queue.length > 0}
        <button
          type="button"
          class="np__up"
          data-pl="queue"
          aria-label="Up next, {player.queue.length}"
          aria-expanded={player.upNext}
          title="Up next"
          onclick={() => (player.upNext = !player.upNext)}
        >
          <ListPlayIcon /><b>{player.queue.length}</b>
        </button>
      {/if}
    </span>
  {/if}
{/each}

<style>
  /* ── seg and bar: the cover in its ring, and play ── */
  .np {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    min-inline-size: 0;
  }

  .np--seg {
    flex: none;
    block-size: 100%;
    padding-inline-end: var(--space-1);
    margin-inline-end: var(--space-1);
    border-inline-end: var(--border-width) var(--border-style)
      color-mix(in oklab, var(--color-text) 14%, transparent);
  }

  .np__open {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-inline-size: 0;
    block-size: 100%;
    padding: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
    touch-action: none;
  }

  .np__disc {
    flex: none;
    display: block;
    block-size: 100%;
    aspect-ratio: 1;
    padding: 2px;
    border-radius: var(--radius-full);
    box-sizing: border-box;
    background: conic-gradient(
      var(--color-interactive) var(--pl-pct, 0%),
      color-mix(in oklab, var(--color-text) 16%, transparent) 0
    );
  }

  .np__disc img,
  .np__disc [data-blank] {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    border-radius: inherit;
    object-fit: cover;
    background: var(--color-surface-secondary);
  }

  .np__play {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    block-size: 100%;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: var(--color-text);
    color: var(--color-background);
    cursor: pointer;
  }

  .np__play :global(svg) {
    inline-size: 45%;
    block-size: 45%;
  }

  /* The bar: a place's height, the words beside the cover, Up next after. */
  .np--bar {
    block-size: var(--tap-target-min);
  }

  .np--bar .np__open {
    padding-inline-end: var(--space-2);
  }

  @media (hover: hover) {
    .np--bar .np__open:hover {
      background: color-mix(in oklab, var(--color-text) 7%, transparent);
    }
  }

  .np__words {
    display: grid;
    min-inline-size: 0;
    max-inline-size: 13rem;
    line-height: var(--leading-tight);
  }

  .np__words b,
  .np__words span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .np__words b {
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
  }

  .np__words span {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .np__up {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    block-size: 100%;
    padding-inline: var(--space-3);
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    cursor: pointer;
  }

  .np__up :global(svg) {
    inline-size: var(--space-5);
    block-size: var(--space-5);
  }

  .np__up b {
    min-inline-size: var(--space-4);
    block-size: var(--space-4);
    padding-inline: var(--space-1);
    border-radius: var(--radius-full);
    background: var(--color-interactive);
    color: var(--color-on-interactive);
    font-size: var(--text-xs);
    line-height: var(--space-4);
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .np__up[aria-expanded='true'] {
    background: var(--color-interactive-subtle);
    color: var(--color-link);
  }

  :is(.np__open, .np__play, .np__up, .np__btn, .np__words):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  /* ── slot: the dock's slot, a glass pill (the banner's place) ── */
  .np--slot {
    position: relative;
    display: grid;
    grid-template-columns: var(--space-10) minmax(0, 1fr) auto auto auto;
    align-items: center;
    gap: var(--space-2);
    block-size: 100%;
    padding: var(--space-1);
    border-radius: var(--dock-banner-radius, var(--radius-full));
    overflow: clip;
    border: var(--border-width) var(--border-style)
      color-mix(in oklab, var(--color-border) 70%, transparent);
    background: color-mix(in oklab, var(--_surface, var(--color-surface)) 88%, transparent);
    backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    -webkit-backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    box-shadow: var(--shadow-lg);
  }

  .np__art {
    display: block;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    border-radius: var(--radius-full);
    object-fit: cover;
    background: var(--color-surface-secondary);
  }

  .np--slot .np__words {
    max-inline-size: none;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
    touch-action: none;
  }

  .np__time {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .np__btn {
    display: grid;
    place-items: center;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    padding: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    cursor: pointer;
  }

  .np__btn :global(svg) {
    inline-size: var(--space-5);
    block-size: var(--space-5);
  }

  /* On a very small phone the time gives way to the title. */
  .np--slot {
    container-type: inline-size;
  }

  @container (max-width: 19.5rem) {
    .np__time {
      display: none;
    }
  }

  /* A whole finger's room, past the 40px that are seen. */
  .np--slot :is(.np__btn, .np__words) {
    position: relative;
  }

  .np--slot :is(.np__btn, .np__words)::after {
    content: '';
    position: absolute;
    inset: calc((100% - max(100%, var(--tap-target-min))) / 2) 0;
  }

  .np--slot .np__btn::after {
    inset: calc((100% - max(100%, var(--tap-target-min))) / 2);
  }

  .np__line {
    position: absolute;
    inset-inline: var(--space-6);
    inset-block-end: 0;
    block-size: 2px;
    background: color-mix(in oklab, var(--color-text) 14%, transparent);
  }

  .np__line b {
    display: block;
    block-size: 100%;
    background: var(--color-interactive);
  }

  /* Shrunk, in the dock's gap: no time, no Stop. */
  .np--slot[data-compact] {
    grid-template-columns: var(--space-10) minmax(0, 1fr) auto;
  }

  .np--slot[data-compact] :is(.np__time, .np__stop) {
    display: none;
  }
</style>
