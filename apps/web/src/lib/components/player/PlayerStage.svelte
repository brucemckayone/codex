<!--
  @component PlayerStage

  The piece's page, showing the one player in place (Codex-4mxee.8.1). The
  page draws no player of its own: it presents this stage to the layout's
  player (`global-player.svelte.ts`), which moves its media box into `slot`.
  So pressing play here, then leaving, carries the same element on, small.

  If another piece holds the player (playing, or paused after playing), this
  stage shows its poster and a Play of its own; the other carries on small
  until it is pressed. One thing plays at a time.

  `slot` has no markup of its own, so Svelte never inserts into it: the box
  moved in is its only child. Its teardown hands the box back in the same
  task (`player.withdraw`), before the moment a browser would pause it.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { goto } from '$app/navigation';
  import {
    ChevronDownIcon,
    MoonIcon,
    PlayIcon,
    SkipBackIcon,
    SkipForwardIcon,
  } from '$lib/components/ui/Icon';
  import { player, type PieceStream, type PlayablePiece, type Sleep } from './global-player.svelte';
  import { getThumbnailUrl } from '$lib/utils/image';
  import UpNextList from './UpNextList.svelte';

  interface Props {
    piece: PlayablePiece;
    stream: PieceStream;
    cinema?: boolean;
    oncinemachange?: (cinema: boolean) => void;
    /** Up next the page knows (a portal's next practices). */
    queue?: PlayablePiece[];
    from?: string;
  }

  const { piece, stream, cinema = false, oncinemachange, queue, from }: Props = $props();

  let slot = $state<HTMLDivElement | null>(null);

  /** Another piece holds the player: this page offers its own Play. */
  const holds = $derived(
    !!player.piece && player.piece.id !== piece.id && (player.started || player.loading)
  );
  /** The box is here (the slot shows it, not the waiting poster). */
  const here = $derived(player.big && player.piece?.id === piece.id);

  $effect(() => {
    // Re-presented when the player frees up (the other piece stops), and
    // when the page's access load re-signs the stream.
    void player.piece?.id;
    void player.started;
    if (!slot) return;
    player.present({ piece, stream, el: slot, cinema, oncinemachange, queue, from });
  });

  onMount(() => {
    const el = slot;
    return () => {
      if (el) player.withdraw(el);
    };
  });

  /* The sleep timer, a recording's (Codex-4mxee.8.3; prototype H,
     kit/piece.js): each press steps on, off to 15 min, 30 min, the end of
     this one, and off again. */
  const SLEEP_ORDER: Sleep[] = ['off', '15', '30', 'end'];
  const SLEEP_WORD: Record<Sleep, string> = {
    off: 'Sleep',
    '15': '15 min',
    '30': '30 min',
    end: 'End of this one',
  };
  const sleepNote = $derived(
    player.sleep === 'end'
      ? 'Stops at the end of this one.'
      : player.sleep === 'off'
        ? ''
        : `Stops in ${player.sleep} minutes of playing.`
  );
  function nextSleep() {
    player.setSleep(SLEEP_ORDER[(SLEEP_ORDER.indexOf(player.sleep) + 1) % SLEEP_ORDER.length]);
  }
  const uid = $props.id();

  /* PULLED DOWN (Codex-4mxee.8.2; prototype H, round M2, moland=corner): a
     swipe down on the picture leaves the page, and the player lands small,
     just above a phone's dock (bottom right). The chevron does the same for
     a key or a tap. Reduced motion: the picture does not follow the finger;
     it just goes. Never from the player's own controls. */
  const reduce = new MediaQuery('(prefers-reduced-motion: reduce)');
  const CONTROLS =
    'button, a, input, select, [role="slider"], media-control-bar, .video-player-controls-container, .audio-player__waveform';
  const PULL_TO_LEAVE = 96;
  let pull = $state(0);
  let pulling: { id: number; x0: number; y0: number; on: boolean } | null = null;
  let swallowUntil = 0;

  function down() {
    const { narrow, docks } = player.frame;
    if (narrow && docks) player.spot = 'br';
    if (player.inApp) history.back();
    else void goto('/');
  }

  function onPullDown(e: PointerEvent) {
    if (!here || !player.started) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as Element).closest(CONTROLS)) return;
    pulling = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false };
  }

  function onPullMove(e: PointerEvent) {
    if (!pulling || e.pointerId !== pulling.id) return;
    const dy = e.clientY - pulling.y0;
    const dx = e.clientX - pulling.x0;
    if (!pulling.on) {
      if (dy > 12 && dy > Math.abs(dx) * 1.5) {
        pulling.on = true;
        try {
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
        } catch {
          // The pointer went; pointerup ends the pull anyway.
        }
      } else if (Math.abs(dx) > 12 || dy < -12) {
        pulling = null;
        return;
      } else return;
    }
    e.preventDefault();
    pull = Math.max(0, dy);
  }

  function onPullUp(e: PointerEvent) {
    if (!pulling || e.pointerId !== pulling.id) return;
    const was = pulling.on;
    pulling = null;
    if (!was) return;
    swallowUntil = performance.now() + 400;
    const far = pull > PULL_TO_LEAVE;
    pull = 0;
    if (far) down();
  }

  function swallow(e: MouseEvent) {
    if (performance.now() < swallowUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function playHere() {
    // Inside the tap: the player mounts and its element is blessed here.
    player.start(piece, { stream, queue, from });
  }
</script>

<div
  class="player-stage"
  data-kind={piece.kind}
  data-here={here ? '' : undefined}
  data-started={here && player.started ? '' : undefined}
>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="player-stage__box"
    data-pulling={pull > 0 ? '' : undefined}
    style:translate={pull > 0 && !reduce.current ? `0 ${pull}px` : undefined}
    style:scale={pull > 0 && !reduce.current ? String(Math.max(0.85, 1 - pull / 1600)) : undefined}
    onpointerdown={onPullDown}
    onpointermove={onPullMove}
    onpointerup={onPullUp}
    onpointercancel={onPullUp}
    onclickcapture={swallow}
  >
  <div class="player-stage__slot" bind:this={slot}></div>
  {#if !here}
    <div class="player-stage__wait" data-holds={holds ? '' : undefined}>
      {#if stream.poster}
        <!-- The file the player draws: xl for a video (the page's poster and
             its preload), sm for a recording. The page passes that same file,
             and asking for its own size gives it back, so this is one fetch. -->
        <img
          class="player-stage__poster"
          src={getThumbnailUrl(stream.poster, piece.kind === 'video' ? 'xl' : 'sm')}
          alt=""
        />
      {/if}
      {#if holds}
        <button type="button" class="player-stage__play" onclick={playHere} aria-label="Play {piece.title}">
          <PlayIcon fill="currentColor" />
        </button>
      {:else}
        <span class="player-stage__skeleton skeleton" aria-hidden="true"></span>
      {/if}
    </div>
  {/if}
  </div>
  {#if here}
    <!-- What the player itself lacks (Codex-4mxee.8.3): 15 seconds either
         way, and a recording's sleep timer. Speed is the player's own. -->
    <div class="player-stage__tools" role="group" aria-label="Player tools">
      {#if player.started}
        <button type="button" class="player-stage__tool" data-pl="small" aria-label="Keep playing small, and go back" onclick={down}>
          <ChevronDownIcon /><span>Play small</span>
        </button>
      {/if}
      <button type="button" class="player-stage__tool" data-pl="back" aria-label="Back 15 seconds" onclick={() => player.skip(-15)}>
        <SkipBackIcon /><span>15 s</span>
      </button>
      <button type="button" class="player-stage__tool" data-pl="fwd" aria-label="Forward 15 seconds" onclick={() => player.skip(15)}>
        <SkipForwardIcon /><span>15 s</span>
      </button>
      {#if piece.kind === 'audio'}
        <button
          type="button"
          class="player-stage__tool"
          data-pl="sleep"
          aria-pressed={player.sleep !== 'off'}
          aria-label="Sleep timer: {player.sleep === 'off' ? 'off' : SLEEP_WORD[player.sleep]}, tap to change"
          onclick={nextSleep}
        >
          <MoonIcon /><span>{SLEEP_WORD[player.sleep]}</span>
        </button>
      {/if}
    </div>
    <p class="player-stage__note" aria-live="polite">{sleepNote}</p>
    {#if player.queue.length > 0}
      <UpNextList headingId="{uid}-up" />
    {/if}
  {/if}
</div>

<style>
  .player-stage {
    display: grid;
    gap: var(--space-3);
  }

  .player-stage__box {
    position: relative;
    display: grid;
  }

  /* Pulled, the picture follows the finger on the travel spring's way back. */
  .player-stage__box:not([data-pulling]) {
    transition:
      translate var(--duration-settle) var(--ease-settle),
      scale var(--duration-settle) var(--ease-settle);
  }

  /* Playing on its page, a vertical swipe on the picture is the pull, not a
     scroll (it has to be claimed before the finger moves). */
  .player-stage[data-started] .player-stage__box {
    touch-action: pan-x pinch-zoom;
  }

  /* A video's picture keeps the page's frame: 16:9, the brand's corner. */
  .player-stage[data-kind='video'] .player-stage__box {
    aspect-ratio: 16 / 9;
    overflow: clip;
    border-radius: var(--radius-lg);
    background: var(--color-surface-tertiary);
  }

  .player-stage__tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .player-stage__tool {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    min-block-size: var(--tap-target-min);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }

  .player-stage__tool :global(svg) {
    inline-size: var(--space-5);
    block-size: var(--space-5);
  }

  .player-stage__tool[aria-pressed='true'] {
    background: var(--color-interactive-subtle);
    border-color: transparent;
    color: var(--color-link);
  }

  .player-stage__tool:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  .player-stage__note {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-link);
  }

  .player-stage__note:empty {
    display: none;
  }

  .player-stage__slot,
  .player-stage__wait {
    grid-area: 1 / 1;
    min-inline-size: 0;
  }

  .player-stage__slot:empty {
    display: none;
  }

  .player-stage__wait {
    position: relative;
    display: grid;
    place-items: center;
    overflow: clip;
    border-radius: var(--radius-lg);
    background: var(--color-surface-secondary);
  }

  .player-stage[data-kind='video'] .player-stage__wait {
    aspect-ratio: 16 / 9;
  }

  .player-stage[data-kind='audio'] .player-stage__wait {
    min-block-size: calc(var(--space-24) + var(--space-16));
  }

  .player-stage__poster {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .player-stage[data-kind='audio'] .player-stage__poster {
    filter: blur(var(--blur-xl));
    scale: 1.1;
  }

  .player-stage__skeleton {
    position: absolute;
    inset: 0;
  }

  .player-stage__play {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: var(--space-16);
    block-size: var(--space-16);
    padding: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: var(--color-interactive);
    color: var(--color-on-interactive);
    box-shadow: var(--shadow-lg);
    cursor: pointer;
  }

  .player-stage__play :global(svg) {
    inline-size: var(--space-7);
    block-size: var(--space-7);
  }

  .player-stage__play:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }
</style>
