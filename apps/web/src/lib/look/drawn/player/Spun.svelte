<!--
  @component The mark as far as a recording has got: the whole line, faint,
  and what has been heard of it. Its line is read when the first one is shown.
-->
<script module lang="ts">
  type Line = typeof import('./spiral/line');
  let line = $state.raw<Line | null>(null);
</script>

<script lang="ts">
  import { onMount } from 'svelte';

  const { at }: { at: number } = $props();

  onMount(() => {
    if (line) return;
    void import('./spiral/line').then((read) => (line = read)).catch(() => {
      // It plays without its picture.
    });
  });
  const whole = $derived(line?.pathTo(1, 5));
  // A point of it is a few seconds of listening: no more often than it shows.
  const step = $derived(Math.round(at * 400) / 400);
  const heard = $derived(line?.pathTo(step, 5));
</script>

<svg class="spun" viewBox="0 0 100 100" aria-hidden="true"><path d={whole} /><path class="on" d={heard} /></svg>
