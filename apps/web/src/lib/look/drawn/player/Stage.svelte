<!--
  @component What plays, on its own page: the app's one player, drawn. It
  takes what `PlayerStage` takes, so a page changes by its import. The layout
  holds the film or the recording and moves it in here (`player.present`), and
  back out as the page goes, so it never stops on the way.

  Where another piece holds the player, this one offers its own Play and the
  other carries on, small, until it is pressed.
-->
<script lang="ts">
  import { onMount, type Snippet, untrack } from 'svelte';
  import { type PieceStream, type PlayablePiece, player } from '$lib/components/player/global-player.svelte';
  import { getPeekControls } from '$lib/piece/peek-state.svelte';
  import * as m from '$paraglide/messages';
  import { step as raised } from '../parts/step.svelte';
  import type { Step } from '../piece/step';
  import { SKIP } from './far';
  import Film from './Film.svelte';
  import { keyOf } from './keys';
  import Listen from './Listen.svelte';
  import { room } from './room.svelte';
  import { startOf } from './start';

  interface Props {
    piece: PlayablePiece;
    /**
     * Null while it is asked whether it is theirs: a recording's page is its
     * room from the start, and nothing in it moves when the answer comes.
     */
    stream: PieceStream | null;
    /** The one thing to do with it now: its words stand on it. */
    step?: Step | null;
    /** Where there is no step: where they were in it, and whether it may begin again. */
    start?: { length: string; resumeAt: number | null; again?: boolean };
    /** Up next the page knows (a portal's next practices). */
    queue?: PlayablePiece[];
    from?: string;
    /**
     * The page leads on itself when it ends (a portal's inside has its own
     * finish): nothing waits to play here, and nothing begins by itself.
     */
    leads?: boolean;
    /**
     * A recording's page is its room: the page's title and what goes with it
     * stand in it, beside the mark. A film's stand under it, on the page.
     */
    head?: Snippet;
    /** What a recording's mark is called as the page moves. */
    travels?: string;
  }

  const { piece, stream, step, start, queue, from, leads = false, head, travels }: Props = $props();

  let slot = $state<HTMLDivElement | null>(null);
  let box = $state<HTMLElement | null>(null);

  /** The one player is here: it is this piece's, and stands in the slot. */
  const here = $derived(player.big && player.piece?.id === piece.id);
  /** Where they were: as the page was told, or where the player has it now. */
  const been = $derived(stream?.initialProgress ?? (player.piece?.id === piece.id ? player.time : 0));
  const begins = $derived(startOf(step, start?.resumeAt ?? null, start?.again));

  $effect(() => {
    // Again when the player is free (the other piece stopped), and when the
    // page's own link is signed again.
    void player.piece?.id;
    void player.started;
    if (slot && stream) player.present({ piece, stream, el: slot, queue, from, leads });
  });
  onMount(() => {
    const el = slot;
    return () => {
      if (el) player.withdraw(el);
    };
  });

  $effect(() => {
    if (box) return room.stand(box, piece.kind === 'video');
  });

  // On a phone a card opens its piece in a sheet, part of the way up.
  const peek = getPeekControls();

  /** In the press: nothing is awaited before the player has it. */
  function play(at?: number) {
    if (!stream) return;
    player.start(piece, { stream, queue, from, at });
    whole();
  }
  /** Playing, or on the whole screen, it is the page and no longer a peek of it. */
  function whole() {
    if (peek?.snap === 'peek') peek.toFull();
  }
  $effect(() => {
    if (room.is) untrack(whole);
  });
  // Back leaves the whole screen, and the page stays with it playing on.
  // Cinema is still the page: Back leaves that as it leaves any page.
  raised(
    () => room.is === 'full',
    () => room.set(null)
  );

  function onkeydown(event: KeyboardEvent) {
    if (!here || !player.started) return;
    const key = keyOf(event, box);
    if (!key || (key === 'cinema' && piece.kind !== 'video')) return;
    event.preventDefault();
    if (key === 'toggle') player.toggle();
    else if (key === 'back') player.skip(-SKIP);
    else if (key === 'on') player.skip(SKIP);
    else if (key === 'sound') player.toggleSound();
    else if (key === 'next') {
      if (!leads) player.goOn();
    }
    else room.toggle(key);
  }

  /** What waits to play, opened from its own button. */
  const next = $derived(leads ? {} : { onnext: () => (player.upNext = !player.upNext), nextOpen: player.upNext });
  const failed = $derived(here ? (player.face?.failed ?? null) : null);
</script>

<svelte:window {onkeydown} />

<div class="pl" data-kind={piece.kind}>
  {#if piece.kind === 'audio'}
    <Listen {piece} start={begins} {here} from={been} asks={!stream} {travels} onplay={play} {...next} {leads} {head} bind:slot bind:box />
  {:else}
    <Film {piece} poster={stream?.poster ?? null} start={begins} {here} onplay={play} {...next} {leads} bind:slot bind:box />
  {/if}
  {#if failed}
    <p class="film__bad" role="alert">{failed} <button type="button" class="ink-under" onclick={() => player.face?.retry()}>{m.drawn_try_again()}</button></p>
  {:else if here && player.slept}
    <p class="film__bad" role="status">{player.slept === 'end' ? m.drawn_player_slept_end() : m.drawn_player_slept()}</p>
  {/if}
</div>
