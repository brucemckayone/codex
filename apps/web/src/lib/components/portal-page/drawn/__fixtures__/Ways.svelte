<!-- @component The ways to pay of a drawn page and nothing else, for way-in.svelte.test.ts. -->
<script lang="ts">
  import type { DocWay } from '$lib/portals/sales/document';
  import { OFFER_PARAM } from '../props';
  import { wayIn } from '../way-in.svelte';

  const { ways }: { ways: DocWay[] } = $props();
  const choice = wayIn(() => ways);
</script>

<form>
  {#each ways as one (one.pathId)}
    <label><input type="radio" name={OFFER_PARAM} value={one.pathId} bind:group={choice.id} />{one.name}</label>
  {/each}
  <button>{choice.way?.button}</button>
</form>
