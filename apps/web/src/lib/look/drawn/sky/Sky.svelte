<!--
  @component The top of For you: the greeting for the hour, over still water
  with the sun where it is. The words are in the first HTML; the picture is
  read after the page, and until it is there (or with no WebGL2) a still line
  stands for the water.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import { themeState } from '$lib/theme.svelte';
  import * as m from '$paraglide/messages';
  import { noise, stroke, thru } from '../draw/pen';
  import type { Horizon } from './horizon';
  import { type PartOfDay, partOfDay } from './hour';

  interface Props {
    /** Their first name, or empty. */
    name: string;
    /** The page's own time, so the server and the browser say the same. */
    now: Date;
  }

  const { name, now }: Props = $props();

  const WATER = stroke(
    thru(
      Array.from({ length: 25 }, (_, i) => [(i / 24) * 1200, 6 + (noise(i * 0.6, 4) - 0.5) * 3] as const),
      5
    ),
    { w: 2, seed: 4, swell: 0.6, taper: 0.02, every: 60, places: 1 }
  );

  /** The hour where they are is only known here: the server says its own. */
  let here = $state<Date | null>(null);
  const part = $derived<PartOfDay>(partOfDay(here ?? now));
  const words = $derived(
    name
      ? {
          morning: m.drawn_hello_morning,
          afternoon: m.drawn_hello_afternoon,
          evening: m.drawn_hello_evening,
        }[part]({ name })
      : {
          morning: m.drawn_hello_morning_plain,
          afternoon: m.drawn_hello_afternoon_plain,
          evening: m.drawn_hello_evening_plain,
        }[part]()
  );

  let box: HTMLElement;
  let said: HTMLElement;
  let horizon: Horizon | null = null;

  onMount(() => {
    let gone = false;
    const hour = new Date();
    here = hour;
    void import('./horizon')
      .then(({ drawHorizon }) =>
        gone ? null : drawHorizon(box, said, { now: hour, still: reducedMotion() })
      )
      .then((drawn) => {
        if (gone) drawn?.end();
        else horizon = drawn;
      })
      // The picture is an extra: without it the still line stands.
      .catch(() => {});
    return () => {
      gone = true;
      horizon?.end();
    };
  });

  // The theme's colours are read as it is drawn, so a new theme draws again.
  $effect(() => {
    void themeState.theme;
    horizon?.again();
  });
</script>

<header class="fy-sky" bind:this={box}>
  <svg class="fy-still" viewBox="0 0 1200 12" preserveAspectRatio="none" aria-hidden="true"><path d={WATER} /></svg>
  <div class="dr-wrap fy-say"><h1 bind:this={said}>{words}</h1></div>
</header>
