<!--
  @component How loud: the speaker turns it off and on, and over it, while you
  point at it, six pen strokes, each taller than the last. Never a line with a
  bead: that means how far, everywhere. A phone has buttons of its own for it.
-->
<script lang="ts" module>
  import { flat, stroke } from '../draw/pen';

  const STEPS = 6;
  /** One stroke for each step, the taller the louder. */
  const STAIR = Array.from({ length: STEPS }, (_, i) =>
    stroke(
      flat(
        [
          [8 + i * 14, 38],
          [8.6 + i * 14, 31 - i * 5.2],
        ],
        5
      ),
      { w: 5.2, seed: i + 2, swell: 0.3, taper: 0.12, every: 9 }
    )
  );
</script>

<script lang="ts">
  import { player } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';

  const quiet = $derived(player.muted || player.volume === 0);
  const step = $derived(quiet ? 0 : Math.round(player.volume * STEPS));
  const label = $derived(quiet ? m.drawn_player_sound_on() : m.drawn_player_sound_off());
</script>

<span class="tl-v">
  <button type="button" data-tool="sound" aria-label={label} title={label} onclick={() => player.toggleSound()}>
    <Icon name={quiet ? 'mute' : 'sound'} />
  </button>
  <span class="tl-v__l">
    <svg viewBox="0 0 86 42" aria-hidden="true">{#each STAIR as d, i (i)}<path {d} class={{ on: i < step }} />{/each}</svg>
    <input
      type="range"
      min="0"
      max={STEPS}
      value={step}
      aria-label={m.drawn_player_loud()}
      aria-valuetext={step ? m.drawn_player_loud_of({ n: String(step), total: String(STEPS) }) : m.drawn_player_loud_none()}
      oninput={(event) => player.setVolume(event.currentTarget.valueAsNumber / STEPS)}
    />
  </span>
</span>
