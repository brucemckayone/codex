<!--
  @component JourneyCard

  The org-landing / discovery adapter over {@link JourneyEntryCard} (Codex-tnwnu).

  This used to be its own card treatment — 16/9 cover, type BELOW the cover, a
  centred fallback glyph visible only when there was no photo. It is now a
  projection: it maps a `JourneyCardView` onto the ONE shared journey entry card
  so the landing carousel, the /explore rail, the library shelf and the dashboard
  threshold all render the same anatomy. The visual decisions, and the reasons
  for the prototype traits that were deliberately NOT reproduced, live in
  `JourneyEntryCard.svelte`.

  Kept as a named component (rather than inlining the mapper at the call site)
  because `JourneyCardView` is the page-builder's DTO — the landing page passes
  it straight through, and this is where that knowledge belongs.

  `progress` (present → the enrolled variant) swaps the price affordance for a
  status line and gives the cover its determinate progress bar.
-->
<script lang="ts">
  import { getHeld, type HeldPortal, NOT_SAID } from '$lib/for-you/held.svelte';
  import type { EnrolledJourneyCard } from '$lib/page-builder';
  import JourneyEntryCard from './JourneyEntryCard.svelte';
  import { type JourneyCardRow, type PortalCardWords, journeyViewEntry } from './journey-entry-card';

  interface Props {
    /**
     * A `JourneyCardView`, or only the part of it the card reads. Its ids tell
     * whose it is: without them nobody inside is told a price.
     */
    journey: JourneyCardRow & HeldPortal;
    /** Destination URL — the caller builds it (cross-org-aware). */
    href: string;
    /**
     * Enrolled progress rollup. When set, the foot renders a status line
     * ("N of M practices" / "Completed" / "Not started yet") instead of the
     * price + "View portal" affordance, and the cover carries a progress bar.
     */
    progress?: {
      percent: number;
      status: EnrolledJourneyCard['status'];
      completedPractices: number;
      totalPractices: number;
    };
    /**
     * The caller's words for this person (see `journeyViewEntry`). Left out,
     * it asks its price, but never of somebody who has it or may have it.
     */
    words?: PortalCardWords;
  }

  const { journey, href, progress, words }: Props = $props();

  const held = getHeld();
  const said = $derived(words ?? (held.here && held.here.portal(journey) !== 'asks' ? NOT_SAID : undefined));
  const entry = $derived(journeyViewEntry(journey, href, progress, said));
</script>

<JourneyEntryCard {...entry} />
