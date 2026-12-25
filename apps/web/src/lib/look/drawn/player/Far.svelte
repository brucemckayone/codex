<!--
  @component How far: the inked line with its bead, and a real slider over it.
  A press anywhere on it goes there; the arrow keys go fifteen seconds. Beside
  it the time, which a press turns into how long is left.
-->
<script lang="ts">
  import { player } from '$lib/components/player/global-player.svelte';
  import { clock } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import Line from '../parts/Line.svelte';
  import { stepOf } from './far';

  const { label }: { label: string } = $props();

  /** Where the finger is, while it is on the line: the film follows when it lets go. */
  let held = $state<number | null>(null);
  let left = $state(false);
  const at = $derived(held ?? player.time);
  const length = $derived(player.duration);
  const far = $derived(length > 0 ? at / length : 0);
  const said = $derived(m.drawn_player_of({ at: clock(at), length: clock(length) }));

  function onkeydown(event: KeyboardEvent) {
    const by = stepOf(event.key);
    if (by === null) return;
    event.preventDefault();
    player.skip(by);
  }
</script>

<span class="film__l">
  <Line at={far} />
  <input
    type="range"
    min="0"
    max={Math.max(1, length)}
    step="any"
    value={at}
    aria-label={label}
    aria-valuetext={said}
    oninput={(event) => (held = event.currentTarget.valueAsNumber)}
    onchange={(event) => {
      player.seek(event.currentTarget.valueAsNumber);
      held = null;
    }}
    {onkeydown}
  />
</span>
<button type="button" class="film__t" aria-label="{said}. {left ? m.drawn_player_show_at() : m.drawn_player_show_left()}" onclick={() => (left = !left)}>
  {left ? m.drawn_player_left({ time: clock(Math.max(0, length - at)) }) : said}
</button>
