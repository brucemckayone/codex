<!--
  @component InsideProgress

  How far you are, in words (prototype H `progressHtml`): "2 of 11 practices"
  and "about 2 h 18 min to go", each part kept whole, the dot between them
  only while they share a line (inside.css `.ins-two`), said with a comma.
-->
<script lang="ts">
  import { type InsidePath, progressParts } from '$lib/portals/inside/model';

  const { path }: { path: InsidePath } = $props();

  const parts = $derived(progressParts(path));
</script>

{#if parts[1]}
  <span class="ins-two"><span class="ins-two__in"><span>{parts[0]}</span><span class="sr-only">, </span><span>{parts[1]}</span></span></span>
{:else}
  {parts[0]}
{/if}
