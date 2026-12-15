<!--
  @component ForYouStartPortals

  Portals to start, on For you (Org Home epic 5, Codex-4mxee.5.3; prototype
  H, kit/app.js `feed`, "Show the thing you sell"): ONE row of the org's
  published portals that are neither yours (Your portal shows those) nor
  already picked, six at most, each its way inside. "See all N" when not every
  portal is in sight; it goes to the Portals page (Codex-4mxee.10.4).

  Gone when there is none to start.
-->
<script lang="ts">
  import { page } from '$app/state';
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import JourneyCard from '$lib/components/journeys/JourneyCard.svelte';
  import type { JourneyCardView } from '$lib/page-builder';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import ForYouHead from './ForYouHead.svelte';

  interface Props {
    portals: readonly JourneyCardView[];
    /** All the org's published portals, for "See all N"; null past the read's cap. */
    total: number | null;
    orgName: string;
    /**
     * Each card's words for this person (`portalCardWords`): never the price
     * of what was bought or what the plan includes. Left out (the access
     * unread), each card reads its own price.
     */
    wordsOf?: (portal: JourneyCardView) => {
      priceCents: number | null;
      membershipLabel: string | null;
      accessLabel: string | null;
    };
  }

  const { portals, total, orgName, wordsOf }: Props = $props();

  const ROW_MAX = 6;
  const headId = $props.id();
  const title = m.for_you_start_portals_title();
  const shown = $derived(portals.slice(0, ROW_MAX));
  const link = $derived(
    total === null
      ? { href: '/portals', label: m.for_you_see_all_plain() }
      : total > shown.length
        ? {
            href: '/portals',
            label: m.for_you_see_all({ count: String(total) }),
          }
        : null
  );
  /** A share of the row, as Also in the library's (prototype H's kit/fy.css). */
  const CARD = 'var(--fy-start-w)';
</script>

{#if shown.length > 0}
  <section class="fy-part" data-part="start-portals" aria-labelledby={headId}>
    <Carousel
      items={shown}
      itemMinWidth={CARD}
      gap="var(--space-4)"
      showArrows={shown.length > 1}
      ariaLabel={title}
    >
      {#snippet head(arrows)}
        <ForYouHead id={headId} {title} {link} {arrows} />
        <p class="fy-part__line">{m.for_you_start_portals_line({ org: orgName })}</p>
      {/snippet}
      {#snippet renderItem(portal)}
        <JourneyCard
          journey={portal}
          href={buildJourneyUrl(
            page.url,
            { slug: portal.slug, id: portal.pageId },
            { surface: 'sales' }
          )}
          words={wordsOf?.(portal)}
        />
      {/snippet}
    </Carousel>
  </section>
{/if}

<style>
  .fy-part {
    --fy-start-w: 60%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    min-inline-size: 0;
  }

  @media (--breakpoint-md) {
    .fy-part {
      --fy-start-w: calc((100% - 2 * var(--space-4)) / 3);
    }
  }

  @media (--breakpoint-xl) {
    .fy-part {
      --fy-start-w: calc((100% - 3 * var(--space-4)) / 4);
    }
  }

  .fy-part__line {
    margin: 0;
    margin-block-start: calc(-1 * var(--space-2));
    color: var(--color-text-secondary);
    text-wrap: pretty;
  }
</style>
