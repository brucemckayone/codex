<!--
  @component How far you are in something: the inked line with a bead at your
  place. 0 to 1; whole, it has no bead. A picture only: say the same in words
  beside it.
-->
<script lang="ts">
  import { clamp } from '../draw/pen';

  const { at = 0 }: { at?: number } = $props();
</script>

<i class="ink-line" style:--at={clamp(at)} data-whole={at >= 1 ? '' : undefined} aria-hidden="true"></i>
