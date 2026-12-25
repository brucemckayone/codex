<!--
  @component The mark: the same spiral as the heart of the rings, in the ink
  of the line, so it is right on paper and in the dark with no picture.
-->
<script lang="ts" module>
  import { MARK } from '../draw/mark';
  import { type Point, stroke } from '../draw/pen';

  const D = MARK.map((line, k) => {
    const points: Point[] = [];
    for (let i = 0; i + 1 < line.length; i += 2) points.push([line[i] ?? 0, line[i + 1] ?? 0]);
    return stroke(points, { w: 5.6, seed: k + 2, swell: 0.4, taper: 0.05, every: 12, places: 1 });
  }).join('');
</script>

<script lang="ts">
  const { class: className = '' }: { class?: string } = $props();
</script>

<svg class="dr-mark {className}" viewBox="-99 -99 198 198" aria-hidden="true"><path d={D} /></svg>
