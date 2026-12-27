<!-- @component Pen lines side by side (`../draw/bundle`), inside an <svg>. -->
<script lang="ts">
  import type { Bundle } from '../draw/bundle';

  const { drawn }: { drawn: Bundle } = $props();
</script>

{#if drawn.pale}<path class="off" d={drawn.pale} />{/if}
{#if drawn.lit}<path class="lit" d={drawn.lit} />{/if}
<path class="on" d={drawn.ink} />
