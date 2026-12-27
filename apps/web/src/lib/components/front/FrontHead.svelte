<!--
  @component FrontHead

  What the front page says of itself: its title, what a shared link shows and
  the structured data. One for every look, from the plan the page draws.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { StructuredData } from '$lib/components/seo';
  import { frontHead } from '$lib/front/front-head';
  import type { FrontPortal } from '$lib/front/front-model';
  import { offerCounts } from '$lib/front/front-model';
  import type { FrontPage } from '$lib/front/front-page';
  import type { FrontView } from '$lib/front/front-view';
  import { buildJourneyUrl } from '$lib/utils/subdomain';

  interface Props {
    front: FrontPage;
    view: FrontView;
    /** The page paints the poster first: only where it is drawn. */
    preload?: boolean;
  }

  const { front, view, preload = false }: Props = $props();

  const portalHref = (p: FrontPortal) =>
    buildJourneyUrl(page.url, { slug: p.slug, id: p.id }, { surface: 'sales' });

  const head = $derived(
    frontHead({
      origin: page.url.origin,
      name: front.org.name,
      line: front.input.line,
      logoUrl: front.org.logoUrl,
      headline: view.top.headline,
      kinds: view.top.kinds,
      plan: view.top.plan,
      orgPicture: front.picture
        ? { src: front.picture.src, share: front.picture.share, alt: front.input.picture?.alt ?? '' }
        : null,
      posterShare: front.poster?.share ?? null,
      poster: front.poster,
      portals: front.input.portals,
      plans: front.input.plans,
      memberPortals: offerCounts(front.input.catalogue, front.input.portals, front.input.plans)
        .memberPortals,
      portalHref,
    })
  );
</script>

<svelte:head>
  <title>{head.title}</title>
  <meta name="description" content={head.description} />
  <link rel="canonical" href={head.url} />
  <meta property="og:type" content="website" />
  <meta property="og:title" content={head.title} />
  <meta property="og:description" content={head.description} />
  <meta property="og:url" content={head.url} />
  {#if head.image}
    <meta property="og:image" content={head.image.src} />
    {#if head.image.w && head.image.h}
      <meta property="og:image:width" content={String(head.image.w)} />
      <meta property="og:image:height" content={String(head.image.h)} />
    {/if}
    {#if head.image.alt}<meta property="og:image:alt" content={head.image.alt} />{/if}
  {/if}
  <meta name="twitter:card" content={head.image ? 'summary_large_image' : 'summary'} />
  {#if preload}
    {#each head.preload as p (p.media)}
      <link rel="preload" as="image" type="image/webp" fetchpriority="high" href={p.href} media={p.media} />
    {/each}
  {/if}
</svelte:head>

<StructuredData data={head.ld} />
