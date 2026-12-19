<!--
  @component HeldPage

  The held page (Codex-4mxee.10.18; `piece-hold.svelte.ts`): the first frame
  of the page a press opens, drawn while the router reads it. Read later by
  PieceHoldHost (no place carries it on its first visit), with what decides
  a hold (`holdOf`), so a press is held only once both are in.
-->
<script lang="ts" module>
  import { holdOf } from '$lib/piece/hold-of';

  export { holdOf };
</script>

<script lang="ts">
  import type { Held } from '$lib/piece/piece-hold.svelte';
  import ForYouHeld from '../for-you/ForYouHeld.svelte';
  import InsideHeld from '../portal-inside/InsideHeld.svelte';
  import SalesHeld from '../portal-page/SalesHeld.svelte';
  import PieceHeld from './PieceHeld.svelte';

  const { held }: { held: Held } = $props();
</script>

{#if held.page === 'inside'}
  <InsideHeld {held} />
{:else if held.page === 'sales'}
  <SalesHeld />
{:else if held.page === 'for-you'}
  <ForYouHeld {held} />
{:else}
  <PieceHeld {held} />
{/if}
