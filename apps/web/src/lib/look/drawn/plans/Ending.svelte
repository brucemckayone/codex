<!-- @component The middle again, where the page ends: the mark, one line, and the way in. -->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import type { Snippet } from 'svelte';

  const { lines, children }: { lines: readonly string[]; children: Snippet } = $props();
  const uid = $props.id();
</script>

<section class="pn-end dr-wrap" aria-labelledby="{uid}-h">
  <i class="pn-tree" data-tree="mark" aria-hidden="true"></i>
  <h2 id="{uid}-h">{m.drawn_plans_middle()}</h2>
  {@render children()}
  {#if lines.length > 0}<p>{lines.join(' ')}</p>{/if}
</section>
