<!--
  @component FrontPortal

  The thing the org sells (H `portal`): its flagship portal (the featured
  one, else the first) as a window on its own colours, a billboard of its
  cover or a framed plate, with "Look inside" and its price; then a shelf of
  the others, as the org's portal cards. With the first screen already on
  the flagship, only the shelf, under its own head.

  With no cover there is no frame: the words take the panel's width.
-->
<script lang="ts">
  import JourneyCard from '$lib/components/journeys/JourneyCard.svelte';
  import type { FrontPortalRow } from '$lib/front/front-data';
  import type { FrontPortal } from '$lib/front/front-model';
  import { lenStep, n } from '$lib/front/front-model';
  import type { PortalView } from '$lib/front/front-view';
  import FrontImg from './FrontImg.svelte';

  interface Props {
    portal: PortalView;
    portalHref: (portal: FrontPortal) => string;
    /** The portal's own row, for its card. */
    rowOf: (portal: FrontPortal) => FrontPortalRow | undefined;
    rowHref: (row: FrontPortalRow) => string;
  }

  const { portal, portalHref, rowOf, rowHref }: Props = $props();

  const p = $derived(portal.flagship);
  const shelf = $derived(
    portal.others
      .map((x) => rowOf(x))
      .filter((row): row is FrontPortalRow => row !== undefined)
  );
  const dark = $derived(portal.layout !== 'plate');
</script>

{#snippet theShelf()}
  {#if shelf.length}
    <div class="fr-shelf">
      <header class="fr-shelf__h">
        <h3 class="fr-h3">{portal.shelfTitle}</h3>
        {#if portal.all}
          <a class="fr-link" href="/portals">All {portal.all} portals</a>
        {/if}
      </header>
      <div class="fr-rail" data-cover="wide" style:--n={Math.min(3, shelf.length)}>
        {#each shelf as row (row.pageId)}
          <JourneyCard journey={row} href={rowHref(row)} />
        {/each}
      </div>
    </div>
  {/if}
{/snippet}

<section class="fr-sec" data-block="portal" data-l={p ? portal.layout : 'shelf'} aria-labelledby="frPortal">
  <div class="fr-wrap">
    {#if p}
      <div
        class="fr-portal"
        data-l={portal.layout}
        data-dark={dark ? 'true' : undefined}
        data-blank={p.image ? undefined : ''}
      >
        {#if dark}
          <div class="fr-portal__ground" aria-hidden="true">
            {#if p.image}
              <FrontImg class="fr-portal__glow" image={p.image} alt="" sizes="40vw" hidden />
            {/if}
          </div>
        {/if}
        {#if p.image && portal.layout === 'billboard'}
          <div class="fr-portal__bill">
            <FrontImg class="fr-portal__img" image={p.image} alt="The cover of {p.title}" sizes="(min-width: 64rem) 58vw, 100vw" />
          </div>
        {:else if p.image}
          <figure class="fr-portal__plate">
            <FrontImg class="fr-portal__img" image={p.image} alt="The cover of {p.title}" sizes="(min-width: 64rem) 50vw, 92vw" />
          </figure>
        {/if}
        <div class="fr-portal__w">
          <p class="fr-label">A guided portal, {n(p.stages, 'stage')} and {n(p.practices, 'practice')}</p>
          <h2 class="fr-h2" id="frPortal" data-len={lenStep(p.title)}>{p.title}</h2>
          {#if p.desc}<p class="fr-body">{p.desc}</p>{/if}
          {#if p.stageNames?.length}
            <!-- Its stages by name (H kit/front.js:410). -->
            <ol class="fr-stages" style:--n={p.stageNames.length}>
              {#each p.stageNames as name, i (i)}
                <li><span class="fr-stages__n">{i + 1}</span><span>{name}</span></li>
              {/each}
            </ol>
          {/if}
          <div class="fr-actions">
            <a
              class="fr-btn fr-portal__go"
              data-v={dark ? 'on-media' : 'primary'}
              data-size="lg"
              href={portalHref(p)}
              data-piece={p.id}
            >Look inside</a>
            {#if portal.price}<span class="fr-portal__price">{portal.price}</span>{/if}
          </div>
        </div>
      </div>
      {@render theShelf()}
    {:else if portal.head}
      <header class="fr-head">
        <h2 class="fr-h2" id="frPortal">{portal.head.title}</h2>
        <p class="fr-sub">{portal.head.sub}</p>
      </header>
      {@render theShelf()}
    {/if}
  </div>
</section>
