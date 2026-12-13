<!--
  @component ForYouPicked

  Picked, on For you (Org Home epic 5, Codex-4mxee.5.3; prototype H,
  kit/rows.js `slidePart`, `feat=slide`, decided 2026-11-30): the org's own
  picks, topped up with its newest to three (marked New), six at most, on ONE
  slider of one size of card. Larger than the library's cards, because the
  picks lead the org's half: two across on a desktop with the next beside its
  arrows; on a phone, one and the edge of the next. One pick: no slider; it
  takes the row, its picture beside its words.

  Its heading: "Picked by <org>" when any pick is the org's own; with none,
  the row is simply the newest, and says so.

  The page places it: up top, or at the foot once its picks are the same as
  on an earlier day (the server's memory, `picksMemory`).
-->
<script lang="ts">
  import { page } from '$app/state';
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import { type ForYouPick, hasOwnPicks, pickId, pickKicker } from '$lib/for-you/org';
  import { cappedSizes } from '$lib/utils/image';
  import { buildContentUrl, buildJourneyUrl } from '$lib/utils/subdomain';
  import { getDisplayThumbnail } from '$lib/utils/thumbnail';
  import * as m from '$paraglide/messages';
  import ForYouHead from './ForYouHead.svelte';
  import ForYouPickCard from './ForYouPickCard.svelte';

  interface Props {
    picks: readonly ForYouPick[];
    orgName: string;
    orgSlug: string;
    /** What each pick takes, once the person's access is read (5.4). */
    takes?: Promise<(pick: ForYouPick) => string | null>;
  }

  const { picks, orgName, orgSlug, takes }: Props = $props();

  const takesOf = (pick: ForYouPick) =>
    takes ? takes.then((words) => words(pick)) : null;

  const headId = $props.id();
  const title = $derived(
    hasOwnPicks(picks)
      ? m.for_you_picked_title({ org: orgName })
      : m.for_you_picked_newest({ org: orgName })
  );

  /** Two across on a desktop, with the next one showing. */
  const CARD = 'calc(var(--space-48) * 3)';
  const SIZES = cappedSizes(82, '36rem');

  function hrefOf(pick: ForYouPick): string {
    if (pick.kind === 'portal') {
      return buildJourneyUrl(
        page.url,
        { slug: pick.portal.slug, id: pick.portal.pageId },
        { surface: 'sales' }
      );
    }
    return buildContentUrl(page.url, {
      slug: pick.piece.slug,
      id: pick.piece.id,
      organizationSlug: pick.piece.organization?.slug ?? orgSlug,
    });
  }

  const imageOf = (pick: ForYouPick): string | null =>
    pick.kind === 'portal'
      ? pick.portal.coverImageUrl
      : getDisplayThumbnail(pick.piece);

  const titleOf = (pick: ForYouPick): string =>
    pick.kind === 'portal' ? pick.portal.title : pick.piece.title;
</script>

{#if picks.length > 0}
  <section class="fy-part" data-part="picked" aria-labelledby={headId}>
    <ForYouHead id={headId} {title} />
    {#if picks.length === 1}
      {#each picks as pick (pickId(pick))}
        <ForYouPickCard
          layout="row"
          href={hrefOf(pick)}
          title={titleOf(pick)}
          image={imageOf(pick)}
          kicker={pickKicker(pick)}
          takes={takesOf(pick)}
          sizes={cappedSizes(100, '45rem')}
        />
      {/each}
    {:else}
      <Carousel
        items={[...picks]}
        itemMinWidth={CARD}
        itemMaxWidth={CARD}
        gap="var(--space-6)"
        showArrows={picks.length > 1}
        ariaLabel={title}
      >
        {#snippet renderItem(pick)}
          <ForYouPickCard
            href={hrefOf(pick)}
            title={titleOf(pick)}
            image={imageOf(pick)}
            kicker={pickKicker(pick)}
            takes={takesOf(pick)}
            sizes={SIZES}
          />
        {/snippet}
      </Carousel>
    {/if}
  </section>
{/if}

<style>
  .fy-part {
    display: grid;
    gap: var(--space-4);
    min-inline-size: 0;
  }
</style>
