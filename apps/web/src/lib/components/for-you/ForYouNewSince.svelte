<!--
  @component ForYouNewSince

  New since you were last here, on For you (Org Home epic 5, Codex-4mxee.5.2;
  prototype H, kit/rows.js `nsSmall`, decided 2026-11-30): ONE row of small
  cards (the card's row form, its picture beside its words, as Continue's
  just above it), since when and how many in its heading ("New since Monday
  6 new"). It keeps one row's height whether one came in or twenty-five.

  Gone when nothing came in, or when all of it is already shown above
  (Continue, Start here). "Since" is the visit row's (3.1): it moves on after
  six hours away; with no earlier visit it reads "this week". "See all N"
  opens the New since page (Codex-4mxee.10.5) whenever not every one is in
  sight (H `all > 3`); its count is the heading's, and the page lists them all.
-->
<script lang="ts">
  import { page } from '$app/state';
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import { ContentCard } from '$lib/components/ui/ContentCard';
  import { newSinceShown } from '$lib/for-you/yours';
  import { newSinceSeeAll, newSinceTitle } from '$lib/new-since/page';
  import { cardTakes } from '$lib/for-you/takes';
  import { pieceLength } from '$lib/kinds/filters';
  import type {
    ForYouAccess,
    ForYouNewSince,
    ForYouPiece,
    ForYouRead,
  } from '$lib/for-you/types';
  import { cappedSizes } from '$lib/utils/image';
  import { buildContentUrl } from '$lib/utils/subdomain';
  import { getDisplayThumbnail } from '$lib/utils/thumbnail';
  import * as m from '$paraglide/messages';
  import ForYouHead from './ForYouHead.svelte';

  interface Props {
    read: ForYouRead<ForYouNewSince>;
    /** What Continue (or Start here) already shows above. */
    shownAbove: ReadonlySet<string>;
    orgSlug: string;
    /** The page's time, so "since" reads the same on the server and here. */
    now: Date;
    /** What opens the cards: each says what it takes (Codex-4mxee.5.4). */
    access: ForYouRead<ForYouAccess>;
  }

  const { read, shownAbove, orgSlug, now, access }: Props = $props();

  const headId = $props.id();
  const shown = $derived(newSinceShown(read, shownAbove));
  const title = $derived(
    read.ok ? newSinceTitle(read.value, now) : m.for_you_new_this_week()
  );
  /** How many came in, as the New since page counts them. */
  const count = $derived(read.ok ? read.value.total : 0);
  const seeAll = $derived(
    newSinceSeeAll(count) ? { href: '/new', label: m.for_you_see_all({ count: String(count) }) } : null
  );

  const kindOf = (piece: ForYouPiece) =>
    piece.contentType === 'written' ? 'article' : piece.contentType;

  // H's rail: three across from md up, the next card peeking on a phone
  // (kit.css .hp-rail, --n:3). Min and max are the same share, so every card
  // in the row is one size.
  const CARD = 'var(--fy-new-w)';
</script>

{#if shown.length > 0}
  <section class="fy-part" data-part="new-since" aria-labelledby={headId}>
    <Carousel
      items={shown}
      itemMinWidth={CARD}
      itemMaxWidth={CARD}
      gap="var(--space-4)"
      showArrows={shown.length > 3}
      ariaLabel={title}
    >
      {#snippet head(arrows)}
        <ForYouHead
          id={headId}
          {title}
          count={m.for_you_new_count({ count: String(count) })}
          link={seeAll}
          {arrows}
        />
      {/snippet}
      {#snippet renderItem(piece)}
        <ContentCard
          variant="compact"
          shape="16:9"
          sizes={cappedSizes(82, '24rem')}
          chrome="transparent"
          id={piece.id}
          title={piece.title}
          thumbnail={getDisplayThumbnail(piece)}
          contentType={kindOf(piece)}
          duration={pieceLength(piece)}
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
    --fy-new-w: 76%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    min-inline-size: 0;
  }

  @media (--breakpoint-md) {
    .fy-part {
      --fy-new-w: calc((100% - 2 * var(--space-4)) / 3);
    }
  }
</style>
