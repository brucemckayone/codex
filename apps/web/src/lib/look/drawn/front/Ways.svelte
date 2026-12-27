<!--
  @component How to come in: free first, then keeping one, then staying. A
  way the space does not have is not there.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import type { WaysIn } from '../pages/front';
  import Join from '../visit/Join.svelte';
  import type { JoinProps } from './props';

  /** Explore, with what is for sale chosen: as its own Filters say it. */
  const FOR_SALE = '/explore?who=buy';

  const { ways, join }: { ways: WaysIn; join: JoinProps } = $props();
</script>

<section class="fp-ways" aria-label={m.drawn_front_ways()}>
  <div class="fp-free">
    <h2>{m.drawn_front_free_head()}</h2>
    <p>{ways.free}</p>
    <div class="fp-acts"><Join {...join} /></div>
  </div>
  {#if ways.keep !== null || ways.stay !== null}
    <div class="fp-oth">
      {#if ways.keep !== null}
        <div><h3>{ways.keep}</h3><p>{m.drawn_front_keep_say()}</p><a class="fp-btn2" href={FOR_SALE}>{m.drawn_front_keep_go()}</a></div>
      {/if}
      {#if ways.stay !== null}
        <div><h3>{ways.stay}</h3><p>{m.drawn_front_stay_say()}</p><a class="fp-btn2" href="/pricing">{m.you_see_membership()}</a></div>
      {/if}
    </div>
  {/if}
</section>
