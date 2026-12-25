<!--
  @component The small player's buttons, on the page and in the dock: play,
  what waits to play and how much of it, and the one that stops it.
-->
<script lang="ts">
  import { player } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import { wrong } from './saying';
  import { stop } from './stop.svelte';

  /** Play alone, where there is no room for more. */
  const { alone = false }: { alone?: boolean } = $props();

  // One that failed was playing as far as its element ever said.
  const on = $derived(!player.paused && !wrong());
  const waiting = $derived(player.queue.length);
  const again = $derived(player.refusal === null && !!player.face?.failed);
  const label = $derived(again ? m.drawn_try_again() : on ? m.drawn_player_pause() : m.drawn_step_play());

  function press() {
    if (again) player.face?.retry();
    else if (player.refusal && player.piece) player.start(player.piece);
    else player.toggle();
  }
</script>

<button type="button" data-pl-ctl data-pl="toggle" aria-label={label} onclick={press}><Icon name={on ? 'pause' : 'play'} /></button>
{#if !alone}
  <button
    type="button"
    data-pl-ctl
    data-pl="queue"
    aria-label={waiting ? m.drawn_player_next_n({ n: String(waiting) }) : m.drawn_player_next()}
    aria-haspopup="dialog"
    aria-expanded={player.upNext}
    onclick={() => (player.upNext = !player.upNext)}
  ><Icon name="list" />{#if waiting}<b>{waiting}</b>{/if}</button>
  <button type="button" data-pl-ctl data-pl="stop" aria-label={m.drawn_player_small_stop()} onclick={stop}><Icon name="close" /></button>
{/if}
