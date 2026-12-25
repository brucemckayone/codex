<!--
  @component The line that runs on down through the portals they are not in:
  into each drawing, out at its foot and over to the next, behind them all.
  Made from where they stand, so it is drawn in the browser, once, and again
  when the page's size changes. A picture that is not there has no line.
-->
<script lang="ts">
  import { type Bundle, bundle, through } from '../draw/bundle';
  import type { Point } from '../draw/pen';
  import Streams from '../parts/Streams.svelte';

  /** How many there are: one more or fewer, and it is drawn again. */
  const { count }: { count: number } = $props();

  let svg = $state<SVGSVGElement>();
  let size = $state.raw({ w: 0, h: 0 });
  let lines = $state.raw<Bundle[]>([]);

  function draw(box: HTMLElement) {
    const { left, top, width, height } = box.getBoundingClientRect();
    const pictures = [...box.querySelectorAll('.px--big .px__p')].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - left + r.width / 2, y: r.top - top, h: r.height };
    });
    size = { w: Math.round(width), h: Math.round(height) };
    lines = pictures.slice(1).map((to, i) => {
      const from = pictures[i] as (typeof pictures)[number];
      const a: Point = [from.x, from.y + from.h * 0.86];
      const b: Point = [to.x, to.y + to.h * 0.14];
      const middle = (a[1] + b[1]) / 2;
      // One under the other, it goes down the edge, clear of the words.
      const under = Math.abs(a[0] - b[0]) < width * 0.12;
      const way: Point[] = under
        ? [a, [width - 6, a[1] + 46], [width - 2, middle], [width - 8, b[1] - 40], b]
        : [
            a,
            [a[0] + (b[0] - a[0]) * 0.1, middle - (middle - a[1]) * 0.35],
            [(a[0] + b[0]) / 2, middle],
            [b[0] - (b[0] - a[0]) * 0.1, middle + (b[1] - middle) * 0.35],
            b,
          ];
      return bundle(through(way), {
        n: 6,
        on: 5,
        gap: under ? 2 : 3.2,
        w: under ? 1 : 1.4,
        seed: i + 5,
        from: 1.8,
        to: 1.8,
        sway: under ? 3 : 12,
      });
    });
  }

  $effect(() => {
    void count;
    const box = svg?.parentElement;
    if (!box) return;
    let soon: ReturnType<typeof setTimeout> | undefined;
    const watch = new ResizeObserver(() => {
      clearTimeout(soon);
      soon = setTimeout(() => draw(box), 50);
    });
    watch.observe(box);
    return () => {
      clearTimeout(soon);
      watch.disconnect();
    };
  });
</script>

<svg class="pp-line" viewBox="0 0 {size.w} {size.h}" aria-hidden="true" bind:this={svg}>
  {#each lines as drawn, i (i)}<Streams {drawn} />{/each}
</svg>
