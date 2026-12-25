<!--
  @component What stands where a part of the Library is still being read: its
  heading and as many lines as are likely, by the part's own classes, so it is
  the part's size at every width. Drawn only inside `Awaits`.
-->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';

  const { count = 4 }: { count?: number } = $props();
</script>

<div class="dr-wait lib__part" aria-hidden="true">
  <div class="lib__h"><h2><Skeleton words={9} /></h2></div>
  <ul class="list">
    {#each { length: count }, i (i)}
      <li class="it">
        <span class="it__a">
          <span class="ink-edge it__p"><Skeleton width="100%" height="100%" order={i} /></span>
          <span class="it__w">
            <b class="it__t"><Skeleton words={i % 4 === 1 ? 26 : 17} order={i} /></b>
            <span class="it__m"><Skeleton words={16} order={i} /></span>
          </span>
        </span>
      </li>
    {/each}
  </ul>
</div>
