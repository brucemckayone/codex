<!--
  @component FrontTaste

  "Start with these" (H `taste`): the free pieces, newest first, those with
  a picture first, at most four, never the one the first screen leads with.
  Each has a short preview a visitor can play now. As a row of the org's
  cards, one large and two small, or a list.

  With one piece in all, it is what is inside: it says more is on the way
  and takes the `#inside` anchor the first screen points to.
-->
<script lang="ts">
  import { kindWord } from '$lib/utils/format';
  import { PlayIcon } from '$lib/components/ui/Icon';
  import type { FrontPiece } from '$lib/front/front-model';
  import { lengthOf } from '$lib/front/front-model';
  import type { TasteView } from '$lib/front/front-view';
  import FrontCard from './FrontCard.svelte';
  import FrontImg from './FrontImg.svelte';

  interface Props {
    taste: TasteView;
    pieceHref: (piece: FrontPiece) => string;
    onpreview: (piece: FrontPiece, from: HTMLElement) => void;
  }

  const { taste, pieceHref, onpreview }: Props = $props();

  const big = $derived(taste.list[0]);
  const rest = $derived(taste.list.slice(1, 3));
</script>

<section
  class="fr-sec"
  data-block="taste"
  data-l={taste.layout}
  id={taste.fold ? 'inside' : undefined}
  aria-labelledby="frTaste"
>
  <div class="fr-wrap">
    <header class="fr-head">
      <h2 class="fr-h2" id="frTaste">{taste.title}</h2>
      <p class="fr-sub">{taste.sub}</p>
    </header>

    {#if taste.layout === 'list'}
      <ol class="fr-list" data-n={taste.list.length}>
        {#each taste.list as p (p.id)}
          <li class="fr-li" data-piece={p.id}>
            <a class="fr-li__a" href={pieceHref(p)}>
              {#if p.image}
                <FrontImg class="fr-li__img" image={p.image} alt="" sizes="4.5rem" />
              {:else}
                <span class="fr-li__img fr-blank"><PlayIcon fill="currentColor" /></span>
              {/if}
              <span class="fr-li__w">
                <b class="fr-li__t">{p.title}</b>
                <span class="fr-li__m">{[kindWord(p.kind), lengthOf(p), p.topic].filter(Boolean).join(', ')}</span>
              </span>
            </a>
            {#if p.preview}
              <button
                type="button"
                class="fr-li__go"
                aria-label="Preview {p.title}"
                onclick={(e) => onpreview(p, e.currentTarget)}
              ><PlayIcon fill="currentColor" /><span>Preview</span></button>
            {/if}
          </li>
        {/each}
      </ol>
    {:else if taste.layout === 'lead' && big}
      <div class="fr-lead">
        <div class="fr-lead__big">
          <FrontCard piece={big} href={pieceHref(big)} big badge="Free" cta="Play a preview" onplay={onpreview} />
        </div>
        <div class="fr-lead__rest">
          {#each rest as p (p.id)}
            <FrontCard piece={p} href={pieceHref(p)} desc={false} badge="Free" cta="Play a preview" onplay={onpreview} />
          {/each}
        </div>
      </div>
    {:else}
      <div
        class="fr-rail"
        data-cover={taste.square ? 'square' : 'wide'}
        style:--n={Math.min(4, Math.max(2, taste.list.length))}
      >
        {#each taste.list as p (p.id)}
          <FrontCard piece={p} href={pieceHref(p)} badge="Free" cta="Play a preview" onplay={onpreview} />
        {/each}
      </div>
    {/if}
  </div>
</section>
