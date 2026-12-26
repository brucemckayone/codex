<!--
  @component You are in: a moment on the way. The page goes on by itself; the
  way to go on at once is the shell's, for it stands there before these words.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import * as m from '$paraglide/messages';
  import Place from './Place.svelte';

  const { first = false, children }: { first?: boolean; children?: Snippet } = $props();
</script>

<Place title={m.drawn_joining_arrived_h()} {first}>
  {#snippet say()}<p class="jn-lead" role="status">{@render children?.()}</p>{/snippet}
</Place>
