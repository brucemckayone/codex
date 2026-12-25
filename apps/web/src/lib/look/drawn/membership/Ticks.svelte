<!-- @component What cancelling means, said before it is done: what stays has a tick, what closes an open ring. -->
<script lang="ts">
  import Icon from '../parts/Icon.svelte';

  const { ticks, closes = 1 }: { ticks: readonly string[]; /** Which one closes. */ closes?: number } = $props();
</script>

<ul class="mb__ticks">
  {#each ticks as tick, i (tick)}
    <li>{#if i === closes}<i class="mb__o" aria-hidden="true"></i>{:else}<Icon name="check" />{/if}<span>{tick}</span></li>
  {/each}
</ul>
