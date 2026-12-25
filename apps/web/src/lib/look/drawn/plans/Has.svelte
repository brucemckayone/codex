<!-- @component Whether a plan has the piece this page was opened from (`?for=`). Nothing while that is not known, or was not asked. -->
<script lang="ts">
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import type { ForPiece } from './read';

  const { piece, tierId }: { piece: Promise<ForPiece | null>; tierId: string } = $props();
</script>

<Awaits value={piece}>
  {#snippet children(one)}
    {#if one}
      {@const has = one.includedInTierIds.includes(tierId)}
      <p class="pn-has" data-testid="tier-content-line" data-includes={has}>
        {#if has}<Icon name="check" />{/if}
        {has ? m.pricing_tier_includes_content({ title: one.title }) : m.pricing_tier_excludes_content({ title: one.title })}
      </p>
    {/if}
  {/snippet}
</Awaits>
