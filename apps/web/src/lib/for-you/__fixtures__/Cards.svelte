<!-- @component The shared cards as a page of a space draws them: none is told whose the thing is. -->
<script lang="ts">
  import { type CardStyle, DEFAULT_CARD_STYLE } from '@codex/validation/pure';
  import { setCardStyleContext } from '$lib/card-styles/context';
  import JourneyCard from '$lib/components/journeys/JourneyCard.svelte';
  import { ContentCard } from '$lib/components/ui/ContentCard';
  import type { JourneyCardView } from '$lib/page-builder';
  import { provideHeld, provideHeldByAsking } from '../held.svelte';

  interface Props {
    /** Left out: a page outside any space. */
    inside?: boolean;
    /** The creators' own address: whether somebody is signed in there. */
    signedIn?: boolean;
    portal: JourneyCardView;
    piece: { id: string; title: string; priceCents: number };
    style?: CardStyle;
  }

  const { inside, signedIn, portal, piece, style = DEFAULT_CARD_STYLE }: Props = $props();
  // svelte-ignore state_referenced_locally
  if (inside !== undefined) provideHeld({ inside: () => inside === true, orgId: () => 'org-1' });
  // svelte-ignore state_referenced_locally
  if (signedIn !== undefined) provideHeldByAsking(() => signedIn === true);
  // svelte-ignore state_referenced_locally
  setCardStyleContext({ style, vars: {} });
</script>

<div id="portal"><JourneyCard journey={portal} href="/journeys/a" /></div>
<div id="piece">
  <ContentCard
    variant="grid"
    id={piece.id}
    title={piece.title}
    contentType="video"
    href="/content/film"
    price={{ amount: piece.priceCents, currency: 'GBP' }}
    contentAccessType="paid"
  />
</div>
