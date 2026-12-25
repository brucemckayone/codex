<!--
  @component What stands where a part is still being read: faint pen lines
  where the cards or the lines will be, each the size of the part, so nothing
  moves when it arrives. Drawn only inside `Awaits`, which decides when a wait
  is long enough to be shown at all.
-->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';

  interface Props {
    shape?: 'cards' | 'lines' | 'band';
    count?: number;
    cols?: number;
  }

  const { shape = 'cards', count = 4, cols = 4 }: Props = $props();
</script>

<div class="dr-wait dr-wait--{shape}" style:--cols={cols}>
  <span class="dr-wait__h"><Skeleton width="13rem" height="2rem" /></span>
  <div class="dr-wait__r">
    {#each Array.from({ length: count }, (_, i) => i) as i (i)}
      <span class="dr-wait__b"><Skeleton width="100%" height="100%" /></span>
    {/each}
  </div>
</div>
