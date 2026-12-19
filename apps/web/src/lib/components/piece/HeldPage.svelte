<!--
  @component HeldPage

  The held page (Codex-4mxee.10.18; `piece-hold.svelte.ts`): the first frame
  of the page a press opens, drawn while the router reads it. Read later by
  PieceHoldHost (no place carries it on its first visit), with what decides
  a hold (`holdOf`), so a press is held only once both are in.

  For you's held page is For you itself, with all its parts: it is read in
  turn, once this is, so the script every place shares names none of them.
  Until it is in, a press on For you is not held (today's move).
-->
<script lang="ts" module>
  import { holdOf as holdFrom } from '$lib/piece/hold-of';

  let ForYouHeld = $state.raw<
    (typeof import('../for-you/ForYouHeld.svelte'))['default'] | null
  >(null);
  import('../for-you/ForYouHeld.svelte').then(
    (m) => {
      ForYouHeld = m.default;
    },
    // Not read: For you is not held.
    () => {}
  );

  export const holdOf: typeof holdFrom = (link, here, press, on) =>
    holdFrom(link, here, press, ForYouHeld ? on : { ...on, frame: null });
</script>

<script lang="ts">
  import type { Held } from '$lib/piece/piece-hold.svelte';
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
  {#if ForYouHeld}
    <ForYouHeld {held} />
  {/if}
{:else}
  <PieceHeld {held} />
{/if}
