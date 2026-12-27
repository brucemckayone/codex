<!--
  @component Small, when something ends and the next is about to begin by
  itself: what it is, how long until it does, and a way to stay. In a phone's
  dock that is drawn in, the two presses are marks.
-->
<script lang="ts">
  import { NEXT_MS, type PlayablePiece, player } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Line from '../parts/Line.svelte';

  const { next }: { next: PlayablePiece } = $props();
</script>

<div class="small__n" role="status" style:--wait="{NEXT_MS}ms">
  <span><small>{m.drawn_player_small_next()}</small><small data-short>{m.drawn_inside_next()}</small><b>{next.title}</b><Line at={0} /></span>
  <button type="button" data-pl-ctl aria-label={m.drawn_player_play_now()} onclick={() => player.goOn()}><Icon name="play" /><span>{m.drawn_player_play_now()}</span></button>
  <button type="button" data-pl-ctl aria-label={m.drawn_inside_stay()} onclick={() => player.stay()}><Icon name="close" /><span>{m.drawn_inside_stay()}</span></button>
</div>
