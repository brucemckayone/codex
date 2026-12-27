<!-- @component The shared cards as a page of a space draws them: none is told whose the thing is. -->
<script lang="ts">
  import RelatedContent from '$lib/components/content/RelatedContent.svelte';
  import JourneyCard from '$lib/components/journeys/JourneyCard.svelte';
  import type { JourneyCardView } from '$lib/page-builder';
  import { provideHeld } from '../held.svelte';

  interface Props {
    /** Left out: a page outside any space. */
    inside?: boolean;
    portal: JourneyCardView;
    pieces: unknown[];
  }

  const { inside, portal, pieces }: Props = $props();
  // svelte-ignore state_referenced_locally
  if (inside !== undefined) provideHeld({ inside: () => inside === true, orgId: () => 'org-1' });
</script>

<div id="portal"><JourneyCard journey={portal} href="/journeys/a" /></div>
<RelatedContent items={pieces as never} hrefBuilder={(item) => `/content/${item.id}`} />
