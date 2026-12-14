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
  import { PlayIcon } from '$lib/components/ui/Icon';
  import { player, type PieceStream, type PlayablePiece } from './global-player.svelte';

  interface Props {
    piece: PlayablePiece;
    stream: PieceStream;
    cinema?: boolean;
    oncinemachange?: (cinema: boolean) => void;
  }

  const { piece, stream, cinema = false, oncinemachange }: Props = $props();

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
    player.present({ piece, stream, el: slot, cinema, oncinemachange });
  });

  onMount(() => {
    const el = slot;
    return () => {
      if (el) player.withdraw(el);
    };
  });

  function playHere() {
    // Inside the tap: the player mounts and its element is blessed here.
    player.start(piece, { stream });
  }
</script>

<div class="player-stage" data-kind={piece.kind} data-here={here ? '' : undefined}>
  <div class="player-stage__slot" bind:this={slot}></div>
  {#if !here}
    <div class="player-stage__wait" data-holds={holds ? '' : undefined}>
      {#if stream.poster}
        <img class="player-stage__poster" src={stream.poster} alt="" />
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

<style>
  .player-stage {
    position: relative;
    display: grid;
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
