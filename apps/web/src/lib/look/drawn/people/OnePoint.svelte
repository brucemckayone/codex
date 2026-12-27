<!--
  @component The space's mark, drawn large: one line that begins at one point
  and goes out. The frame's (`../frame/Mark.svelte`) is made for the size of a
  letter, and shows its corners at this one. Here the same tracing is one
  smooth thin line, three times at sizes a little apart, so the lines lie
  together at the heart and open outward, as an engraver's do.
-->
<script lang="ts" module>
  import { MARK } from '../draw/mark';

  /** Through the middle between each two points, each point the bend. */
  const D = MARK.map((line) => {
    const xy = (i: number): [number, number] => [line[2 * i] ?? 0, line[2 * i + 1] ?? 0];
    const last = line.length / 2 - 1;
    let d = `M${xy(0).join(' ')}`;
    for (let i = 1; i < last; i++) {
      const [x, y] = xy(i);
      const [a, b] = xy(i + 1);
      d += `Q${x} ${y} ${(x + a) / 2} ${(y + b) / 2}`;
    }
    return `${d}L${xy(last).join(' ')}`;
  }).join('');
</script>

<script lang="ts">
  const uid = $props.id();
</script>

<svg class="pe-point" viewBox="-104 -104 208 208" aria-hidden="true">
  <path id="{uid}-l" d={D} />
  <use href="#{uid}-l" transform="scale(.965)" />
  <use href="#{uid}-l" transform="scale(1.035)" />
</svg>
