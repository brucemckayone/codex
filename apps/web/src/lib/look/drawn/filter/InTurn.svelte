<!--
  @component "Play them in turn": the first that plays, now, and the rest of
  the list is Up next. Nothing for fewer than two, or where there is no player.
-->
<script lang="ts">
  import { hasPlayerHost, type PlayablePiece, player } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';

  interface Props {
    /** The ones that play and are open to them, in the list's order. */
    pieces: readonly PlayablePiece[];
    /** What Up next says it came from. */
    from: string;
  }

  const { pieces, from }: Props = $props();
  const hosted = hasPlayerHost();

  /** In the press, with nothing awaited before it: iOS plays only from a tap. */
  function play() {
    const [now, ...rest] = pieces;
    if (now) player.start(now, { queue: rest, from });
  }
</script>

{#if hosted && pieces.length > 1}
  <button class="fl-p" type="button" onclick={play}><Icon name="play" /><span class="ink-under">{m.drawn_filter_turn()}</span></button>
{/if}
