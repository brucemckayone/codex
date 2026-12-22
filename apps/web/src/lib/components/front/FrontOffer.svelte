<!--
  @component FrontOffer

  The ways in (H `offer`): up to three, priced in pounds. Join (free), buy
  one thing, become a member. As three steps up, membership the top step on
  the org's own ground, or as a table. It holds the `#ways` anchor.
-->
<script lang="ts">
  import type { OfferView } from '$lib/front/front-view';
  import FrontAsk from './FrontAsk.svelte';

  interface Props {
    offer: OfferView;
    ask: string;
    me: 'new' | 'signed';
    busy: boolean;
    onfollow: () => void;
  }

  const { offer, ask, me, busy, onfollow }: Props = $props();
</script>

<section class="fr-sec" data-block="offer" data-l={offer.layout} id="ways" aria-labelledby="frWays">
  <div class="fr-wrap">
    <header class="fr-head">
      <h2 class="fr-h2" id="frWays">{offer.title}</h2>
      <p class="fr-sub">{offer.sub}</p>
    </header>
    <ol class="fr-ways" data-l={offer.layout} style:--n={offer.ways.length}>
      {#each offer.ways as w, i (w.key)}
        <li
          class="fr-way"
          data-way={w.key}
          style:--i={i}
          data-dark={offer.layout === 'steps' && w.key === 'member' ? 'true' : undefined}
        >
          <p class="fr-way__price">{w.price}</p>
          {#if w.small}<p class="fr-way__small">{w.small}</p>{/if}
          <h3 class="fr-way__name">{w.name}</h3>
          <p class="fr-way__text">{w.text}</p>
          <div class="fr-way__act">
            {#if w.key === 'free'}
              <FrontAsk words={ask} size="md" {me} {busy} {onfollow} />
            {:else if w.key === 'one'}
              <a class="fr-link" href="/explore">See what is for sale</a>
            {:else}
              <a
                class="fr-btn"
                data-v={offer.layout === 'steps' ? 'on-media' : 'quiet'}
                data-size="md"
                href="/pricing">See membership</a>
            {/if}
          </div>
        </li>
      {/each}
    </ol>
  </div>
</section>
