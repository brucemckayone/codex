<!--
  @component ForYouLibrary

  Also in the library, on For you (Org Home epic 5, Codex-4mxee.5.3;
  prototype H, kit/app.js `feed`, "Give a taste"): ONE row of small square
  cards, four to a view on a desktop, of the org's newest that the page does
  not already show (Continue, Start here, New since, Picked), eight at most.
  "Browse" goes to the rest: the kind views (`/browse`, Codex-4mxee.6.1).

  Gone when there is nothing left to show.
-->
<script lang="ts">
  import { page } from '$app/state';
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import { ContentCard } from '$lib/components/ui/ContentCard';
  import { pieceKind } from '$lib/for-you/org';
  import { cardTakes } from '$lib/for-you/takes';
  import type {
    ForYouAccess,
    ForYouPiece,
    ForYouRead,
  } from '$lib/for-you/types';
  import { cappedSizes } from '$lib/utils/image';
  import { buildContentUrl } from '$lib/utils/subdomain';
  import { getDisplayThumbnail } from '$lib/utils/thumbnail';
  import * as m from '$paraglide/messages';
  import ForYouHead from './ForYouHead.svelte';

  interface Props {
    pieces: readonly ForYouPiece[];
    orgSlug: string;
    /** What opens the cards: each says what it takes (Codex-4mxee.5.4). */
    access: ForYouRead<ForYouAccess>;
  }

  const { pieces, orgSlug, access }: Props = $props();

  const headId = $props.id();
  const title = m.for_you_library_title();
  const CARD = 'calc(var(--space-48) + var(--space-8))';
</script>

{#if pieces.length > 0}
  <section class="fy-part" data-part="library" aria-labelledby={headId}>
    <ForYouHead
      id={headId}
      {title}
      link={{ href: '/browse', label: m.for_you_library_browse() }}
    />
    <Carousel
      items={[...pieces]}
      itemMinWidth={CARD}
      gap="var(--space-4)"
      showArrows={pieces.length > 4}
      ariaLabel={title}
    >
      {#snippet renderItem(piece)}
        <ContentCard
          variant="grid"
          shape="1:1"
          sizes={cappedSizes(82, '14rem')}
          chrome="transparent"
          id={piece.id}
          title={piece.title}
          thumbnail={getDisplayThumbnail(piece)}
          contentType={pieceKind(piece)}
          duration={piece.mediaItem?.durationSeconds ?? null}
          {...cardTakes(piece, access)}
          href={buildContentUrl(page.url, {
            slug: piece.slug,
            id: piece.id,
            organizationSlug: piece.organization?.slug ?? orgSlug,
          })}
        />
      {/snippet}
    </Carousel>
  </section>
{/if}

<style>
  .fy-part {
    display: grid;
    gap: var(--space-4);
    min-inline-size: 0;
  }
</style>
