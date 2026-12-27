<!--
  @component A film, in its own colours. Nothing is drawn over it but its
  controls, and they go away while it plays. Before that its picture stands
  there with the one thing to do on it. The film itself is the layout's one
  player, moved into `slot` (`Stage.svelte`).
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
  import { goto } from '$app/navigation';
  import { player } from '$lib/components/player/global-player.svelte';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import { ownPicture } from '../parts/own-picture';
  import Ending from './Ending.svelte';
  import Far from './Far.svelte';
  import { SKIP } from './far';
  import { isUnder } from './over';
  import { twice } from './press';
  import { pull } from './pull';
  import { room } from './room.svelte';
  import type { Start } from './start';
  import Tools from './Tools.svelte';

  interface Props {
    piece: PlayablePiece;
    poster: string | null;
    start: Start;
    /** It is in the player, here. */
    here: boolean;
    onplay: (from?: number) => void;
    onnext?: () => void;
    nextOpen?: boolean;
    /** The page leads on itself when it ends. */
    leads?: boolean;
    slot: HTMLDivElement | null;
    box: HTMLElement | null;
  }

  let { piece, poster, start, here, onplay, onnext, nextOpen, leads = false, slot = $bindable(), box = $bindable() }: Props = $props();

  const begun = $derived(here && player.started && !player.ended);
  const ended = $derived(here && player.ended);
  const face = $derived(here ? player.face : null);
  // One that failed was playing as far as its element ever said.
  const on = $derived(begun && !player.paused && !face?.failed);
  const waits = $derived((begun || (here && player.loading)) && !!face?.waiting);

  /** Its own picture is there: until then the still stands. */
  let shown = $state(false);
  $effect(() => {
    if (!begun) shown = false;
    else if (!face?.waiting) shown = true;
  });

  // ── The controls: there while you move, or while it stands still ──
  const REST_MS = 2600;
  let awake = $state(true);
  let resting: ReturnType<typeof setTimeout> | undefined;
  function wake() {
    awake = true;
    clearTimeout(resting);
    resting = setTimeout(() => {
      const at = document.activeElement;
      // A key brought them, or a choice is open: they stay.
      const kept = (at !== box && at?.matches(':focus-visible') && box?.contains(at)) || isUnder(box);
      if (!kept) awake = false;
    }, REST_MS);
  }
  $effect(() => {
    void on;
    wake();
  });
  onMount(() => () => clearTimeout(resting));

  // ── A press on the picture ──
  let skipped = $state<'back' | 'on' | null>(null);
  let said: ReturnType<typeof setTimeout> | undefined;
  onMount(() => () => clearTimeout(said));
  /** As the finger came down: it moves a little before it is up again, and that wakes them. */
  let wasAwake = true;
  const press = twice({
    // A finger's first press shows the controls; the next one pauses.
    once: (touch) => {
      if (touch && !wasAwake) wake();
      else {
        player.toggle();
        wake();
      }
    },
    twice: (side) => {
      player.skip(side === 'back' ? -SKIP : SKIP);
      skipped = side;
      clearTimeout(said);
      said = setTimeout(() => (skipped = null), 600);
    },
  });
  onMount(() => press.stop);
  function onpointerdown(event: PointerEvent) {
    wasAwake = awake;
    press.onpointerdown(event);
  }

  const still = $derived(poster && getThumbnailUrl(poster, 'xl'));
  const pulled = pull({
    // It plays on, small, where they came from, as with Back.
    small: () => {
      if (player.inApp) history.back();
      else void goto('/');
    },
    whole: (from) => room.set(null, from),
  });
</script>

<!-- These only bring the controls back; everything it does has a button. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="film in-dark"
  role="group"
  tabindex="-1"
  aria-label={m.drawn_player_film({ title: piece.title })}
  data-begun={begun ? '' : undefined}
  data-on={on ? '' : undefined}
  data-awake={awake || !on ? '' : undefined}
  data-shown={shown || ended ? '' : undefined}
  bind:this={box}
  {@attach pulled}
  onpointermove={wake}
  onfocusin={wake}
  onkeydown={wake}
>
  <div class="film__p">
    <div class="film__v" bind:this={slot}></div>
    {#each still ? [still] : [] as src (src)}
      <!-- The file the page asked for first, so it is one fetch. -->
      <img {src} {@attach ownPicture(src)} alt="" fetchpriority="high" />
    {/each}
  </div>
  {#if begun}
    <!-- For a pointer and a finger only: the buttons below are the keyboard's. -->
    <div class="film__s" aria-hidden="true" {onpointerdown} onclick={press.onclick}>
      {#if skipped}<b data-side={skipped}>{skipped === 'back' ? '−' : '+'}{SKIP}</b>{/if}
    </div>
  {:else if !ended}
    <button class="film__go" type="button" aria-label="{start.words}: {piece.title}. {start.line}" onclick={() => onplay(start.fromStart ? 0 : undefined)}>
      <i><Icon name="play" /></i>
      <span><b>{start.words}</b>{#if start.line}<small>{start.line}</small>{/if}</span>
    </button>
    {#if start.again}
      <button class="film__2 ink-under" type="button" onclick={() => onplay(0)}>{start.again}</button>
    {:else if start.after}
      <a class="film__2 ink-under" href={start.after.href}>{start.after.words}</a>
    {/if}
  {/if}
  {#if waits}<p class="film__w" role="status"><span class="hid">{m.drawn_player_loading()}</span></p>{/if}
  {#if here}
    <div class="film__c" inert={!begun}>
      <button type="button" aria-label={on ? m.drawn_player_pause() : m.drawn_step_play()} onclick={() => player.toggle()}><Icon name={on ? 'pause' : 'play'} /></button>
      <button type="button" class="film__j" aria-label={m.drawn_player_back()} title={m.drawn_player_back()} onclick={() => player.skip(-SKIP)}><Icon name="back" /><span>{SKIP}</span></button>
      <button type="button" class="film__j" data-last aria-label={m.drawn_player_on()} title={m.drawn_player_on()} onclick={() => player.skip(SKIP)}><Icon name="on" /><span>{SKIP}</span></button>
      <Far label={m.drawn_player_far_film()} />
      <Tools kind="video" {onnext} {nextOpen} />
    </div>
  {/if}
  {#if ended}<Ending after={start.after} {leads} mark onagain={() => onplay(0)} />{/if}
</div>
