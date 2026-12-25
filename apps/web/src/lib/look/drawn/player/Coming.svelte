<!--
  @component Small, when something ends and the next is about to begin by
  itself: what it is, how long until it does, and a way to stay.
-->
<script lang="ts">
  import { NEXT_MS, type PlayablePiece, player } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
  import Line from '../parts/Line.svelte';

  const { next }: { next: PlayablePiece } = $props();
</script>

<div class="small__n" role="status" style:--wait="{NEXT_MS}ms">
  <span><small>{m.drawn_player_small_next()}</small><b>{next.title}</b><Line at={0} /></span>
  <button type="button" data-pl-ctl onclick={() => player.goOn()}>{m.drawn_player_play_now()}</button>
  <button type="button" data-pl-ctl onclick={() => player.stay()}>{m.drawn_inside_stay()}</button>
</div>
