<!--
  @component FrontProof

  "What members say" (H `proof`): only the org's own quotes, each given with
  the person's permission (the setting refuses one without it), as one large
  quote or three. The org may switch it off; with no quotes it is not drawn.
-->
<script lang="ts">
  import type { ProofView } from '$lib/front/front-view';

  interface Props {
    proof: ProofView;
  }

  const { proof }: Props = $props();
  const first = $derived(proof.quotes[0]);
</script>

{#snippet quote(q: { text: string; by: string }, big: boolean)}
  <figure class="fr-quote" data-big={big ? '' : undefined}>
    <blockquote><p>{q.text}</p></blockquote>
    <figcaption>{q.by}</figcaption>
  </figure>
{/snippet}

<section class="fr-sec" data-block="proof" data-l={proof.layout} aria-labelledby="frProof">
  <div class="fr-wrap">
    <header class="fr-head"><h2 class="fr-h2" id="frProof">What members say</h2></header>
    {#if proof.layout === 'one' && first}
      {@render quote(first, true)}
    {:else}
      <div class="fr-quotes">
        {#each proof.quotes as q, i (i)}{@render quote(q, false)}{/each}
      </div>
    {/if}
  </div>
</section>
