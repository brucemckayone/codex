<!--
  @component What stands in Search while something is still being read: rows,
  or topics, in their own classes, so they are the size of what lands.
-->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';

  const { topics = false }: { topics?: boolean } = $props();
</script>

{#if topics}
  <div class="sr__g sr__g--ways" aria-hidden="true">
    <header><h2><Skeleton words={6} /></h2></header>
    <ul class="sr__ws">
      {#each { length: 6 }, i (i)}
        <li><span class="sr__w"><svg viewBox="0 0 26 84"></svg><span><b><Skeleton words={9} order={i} /></b><span class="sr__wn"><Skeleton words={14} order={i} /></span></span></span></li>
      {/each}
    </ul>
  </div>
{:else}
  <div class="sr__gs" data-one aria-hidden="true">
    <div class="sr__g">
      <ul class="list">
        {#each { length: 6 }, i (i)}
          <li class="it">
            <span class="it__a">
              <span class="ink-edge it__p"><Skeleton width="100%" height="100%" order={i} /></span>
              <span class="it__w"><b class="it__t"><Skeleton words={i % 4 === 1 ? 26 : 17} order={i} /></b><span class="it__m"><Skeleton words={16} order={i} /></span></span>
            </span>
          </li>
        {/each}
      </ul>
    </div>
  </div>
{/if}
