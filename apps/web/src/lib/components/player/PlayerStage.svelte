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
    SparkleIcon,
  } from '$lib/components/ui/Icon';
  import { canShowImmersive } from '$lib/components/AudioPlayer/immersive-support';
  import { player, type PieceStream, type PlayablePiece, type Sleep } from './global-player.svelte';
  import { RotateCcwIcon } from '$lib/components/ui/Icon';
  import { clock, waveOf } from '$lib/piece/piece-page';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import UpNextList from './UpNextList.svelte';

  interface Props {
    piece: PlayablePiece;
    stream: PieceStream;
    cinema?: boolean;
    oncinemachange?: (cinema: boolean) => void;
    /** Up next the page knows (a portal's next practices). */
    queue?: PlayablePiece[];
    from?: string;
    /**
     * The piece page's start (Codex-4mxee.9.2; prototype H, kit/piece.js
     * stage): until it plays, the picture (a recording: its cover over its
     * own blur) with one glass Play, its length or "Resume from 9:24", and
     * Start again. The press plays the box already here, in place. Left out,
     * the stage shows the player's own start, as before. `again: false`
     * leaves out Start again (a portal's inside, H kit/portalspace.js).
     */
    start?: { length: string; resumeAt: number | null; again?: boolean };
    /** Up next under the stage; false where the page draws it beside (H's side look). */
    upNext?: boolean;
  }

  const {
    piece,
    stream,
    cinema = false,
    oncinemachange,
    queue,
    from,
    start,
    upNext = true,
  }: Props = $props();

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
  /* IMMERSIVE (Codex-4mxee.10.6; prototype H, kit/piece.js `data-pc`):
     while a recording plays here, the app's full-screen listening view in
     the org's colours, opened inside the press (it may go full screen).
     Offered only where a modal dialog can open; true until hydrated, so the
     server's markup and every browser that can show it never change. */
  let immersiveOffered = $state(true);
  $effect(() => {
    immersiveOffered = canShowImmersive();
  });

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

  /** The start layer shows: before this piece plays (here and waiting, or another holds it). */
  const starting = $derived(!!start && (here ? !player.started : holds));
  function startAgain() {
    player.start(piece, { stream, queue, from, at: 0 });
  }
</script>

<!-- H's start (`start`): the picture, a glass Play, its line, Start again. -->
{#snippet startLayer(s: { length: string; resumeAt: number | null; again?: boolean })}
  <div class="player-stage__start" data-kind={piece.kind}>
    {#if stream.poster}
      {#if piece.kind === 'audio'}
        <img class="player-stage__start-blur" src={getThumbnailUrl(stream.poster, 'sm')} alt="" />
        <span class="player-stage__start-tint" aria-hidden="true"></span>
        <img class="player-stage__start-cover" src={getThumbnailUrl(stream.poster, 'md')} alt="" />
      {:else}
        <img class="player-stage__start-pic" src={getThumbnailUrl(stream.poster, 'xl')} alt="" />
        <span class="player-stage__start-shade" aria-hidden="true"></span>
      {/if}
    {/if}
    {#if piece.kind === 'audio'}
      <!-- Still, before it plays: it grows in with the page (H's pc-wave--still). -->
      <div class="player-stage__wave" aria-hidden="true">
        {#each waveOf(piece.id) as bar, i (i)}<i style:block-size="{bar}%"></i>{/each}
      </div>
    {/if}
    <div class="player-stage__go">
      <button
        type="button"
        class="player-stage__glass player-stage__glass--play"
        data-pc="play"
        aria-label={s.resumeAt !== null ? m.piece_resume_from({ time: clock(s.resumeAt) }) : m.piece_play()}
        onclick={playHere}
      >
        <PlayIcon fill="currentColor" />
      </button>
      <span class="player-stage__line">
        {s.resumeAt !== null ? m.piece_resume_from({ time: clock(s.resumeAt) }) : m.piece_play_line({ length: s.length })}
      </span>
      {#if s.resumeAt !== null && s.again !== false}
        <button type="button" class="player-stage__glass player-stage__glass--small" data-pc="again" onclick={startAgain}>
          <RotateCcwIcon /><span>{m.piece_start_again()}</span>
        </button>
      {/if}
    </div>
  </div>
{/snippet}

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
    data-starting={starting ? '' : undefined}
    style:translate={pull > 0 && !reduce.current ? `0 ${pull}px` : undefined}
    style:scale={pull > 0 && !reduce.current ? String(Math.max(0.85, 1 - pull / 1600)) : undefined}
    onpointerdown={onPullDown}
    onpointermove={onPullMove}
    onpointerup={onPullUp}
    onpointercancel={onPullUp}
    onclickcapture={swallow}
  >
  <div class="player-stage__slot" bind:this={slot}></div>
  {#if start && starting}
    {@render startLayer(start)}
  {:else if !here}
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
  {#if here && (!start || player.started)}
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
        {#if player.started && immersiveOffered}
          <button
            type="button"
            class="player-stage__tool"
            data-pl="immersive"
            aria-haspopup="dialog"
            onclick={(e) => player.immersive(e.currentTarget)}
          >
            <SparkleIcon /><span>Immersive</span>
          </button>
        {/if}
      {/if}
    </div>
    <p class="player-stage__note" aria-live="polite">{sleepNote}</p>
    {#if upNext && player.queue.length > 0}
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

  /* ── The piece page's start (Codex-4mxee.9.2; prototype H, kit/piece.css
     .pc-start, .pc-glass, .pc-aud). Over a picture the ink is light in either
     theme, as the small player's is (no token holds a fixed light ink). ── */
  .player-stage__start {
    --_on-media: white;
    --_glass: color-mix(in oklab, black 36%, transparent);
    --_glass-edge: color-mix(in oklab, white 24%, transparent);
    grid-area: 1 / 1;
    position: relative;
    isolation: isolate;
    display: grid;
    place-items: center;
    min-inline-size: 0;
    overflow: clip;
    border-radius: var(--radius-lg);
    background: var(--color-surface-secondary);
    color: var(--_on-media);
  }

  .player-stage[data-kind='video'] .player-stage__start {
    aspect-ratio: 16 / 9;
  }

  /* Waiting to start, the box is held under the start (a recording's takes no room). */
  .player-stage__box[data-starting] .player-stage__slot {
    visibility: hidden;
  }

  .player-stage[data-kind='audio'] .player-stage__box[data-starting] .player-stage__slot {
    display: none;
  }

  .player-stage__start-pic,
  .player-stage__start-shade {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
  }

  .player-stage__start-pic {
    z-index: -2;
    object-fit: cover;
  }

  .player-stage__start-shade {
    z-index: -1;
    background: linear-gradient(
      to top,
      color-mix(in oklab, black 55%, transparent),
      transparent 45%,
      color-mix(in oklab, black 25%, transparent)
    );
  }

  /* A recording: its cover over its own blur, tinted with the brand. It grows
     with a peek pulled up (--pc-p: 0 at the peek, 1 the whole page). */
  .player-stage[data-kind='audio'] .player-stage__start {
    gap: calc(var(--space-2) + var(--space-2) * var(--pc-p, 1));
    padding: calc(var(--space-5) + var(--space-3) * var(--pc-p, 1)) var(--space-5)
      calc(var(--space-4) + var(--space-2) * var(--pc-p, 1));
    border-radius: max(var(--radius-xl), var(--space-4));
    background: black;
  }

  .player-stage__start-blur {
    position: absolute;
    inset: -12%;
    z-index: -2;
    inline-size: 124%;
    block-size: 124%;
    object-fit: cover;
    filter: blur(var(--blur-2xl)) saturate(1.4);
  }

  .player-stage__start-tint {
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(
      to bottom,
      color-mix(in oklab, color-mix(in oklab, var(--color-interactive) 30%, black) 40%, transparent),
      color-mix(in oklab, black 62%, transparent)
    );
  }

  .player-stage__start-cover {
    inline-size: calc(var(--space-24) + (min(64%, 15rem) - var(--space-24)) * var(--pc-p, 1));
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: var(--radius-lg);
    box-shadow: 0 var(--space-4) var(--space-10) color-mix(in oklab, black 45%, transparent);
  }

  .player-stage__wave {
    display: flex;
    align-items: center;
    gap: 2px;
    inline-size: 100%;
    max-inline-size: 30rem;
    block-size: calc(var(--space-8) * var(--pc-p, 1));
    opacity: calc(0.55 * var(--pc-p, 1));
  }

  .player-stage__wave i {
    flex: 1;
    min-block-size: 8%;
    border-radius: var(--radius-full);
    background: color-mix(in oklab, white 30%, transparent);
  }

  .player-stage__go {
    display: grid;
    justify-items: center;
    gap: var(--space-2);
  }

  .player-stage__line {
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    text-shadow: 0 1px var(--space-2) color-mix(in oklab, black 55%, transparent);
  }

  .player-stage__glass {
    display: inline-grid;
    place-items: center;
    inline-size: var(--space-12);
    block-size: var(--space-12);
    padding: 0;
    border: var(--border-width) var(--border-style) var(--_glass-edge);
    border-radius: var(--radius-full);
    background: var(--_glass);
    backdrop-filter: blur(var(--blur-lg)) saturate(1.6);
    -webkit-backdrop-filter: blur(var(--blur-lg)) saturate(1.6);
    box-shadow:
      inset 0 1px 0 color-mix(in oklab, white 42%, transparent),
      0 var(--space-1) var(--space-4) color-mix(in oklab, black 25%, transparent);
    color: var(--_on-media);
    font: inherit;
    cursor: pointer;
  }

  .player-stage__glass--play {
    inline-size: var(--space-16);
    block-size: var(--space-16);
    background: color-mix(in oklab, white 88%, transparent);
    color: black;
  }

  .player-stage__glass--play :global(svg) {
    inline-size: 36%;
    block-size: 36%;
  }

  .player-stage__glass--small {
    display: inline-flex;
    gap: var(--space-2);
    inline-size: auto;
    block-size: var(--space-9);
    padding-inline: var(--space-3);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
  }

  .player-stage__glass--small :global(svg) {
    inline-size: var(--space-5);
    block-size: var(--space-5);
  }

  .player-stage__glass:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }
</style>
