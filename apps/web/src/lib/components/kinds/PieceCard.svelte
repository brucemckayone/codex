<!--
  @component PieceCard

  One piece's card on Browse's shelves and grids and a topic's page
  (Codex-4mxee.6): the app's ContentCard, one shape per kind so a row is
  one card size (a film and an article wide, a recording square), saying
  what it takes (5.4: Members, a price, Bought) and, open, what it is
  (prototype H's foot: Free, Free for followers, Included with membership),
  with its length and its maker.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { ContentCard } from '$lib/components/ui/ContentCard';
  import { cardTakes } from '$lib/for-you/takes';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { Piece, PieceType } from '$lib/kinds/filters';
  import { buildContentUrl } from '$lib/utils/subdomain';

  interface Props {
    piece: Piece;
    access: ForYouRead<ForYouAccess>;
    orgSlug: string;
    /** The card's width on the page, for its picture's file. */
    sizes: string;
    /**
     * One shape for a row that mixes kinds (a topic's page): every card in a
     * row is one size. Left out, each kind keeps its own.
     */
    shape?: '16:9' | '1:1';
    /** The featured card, the row's whole width (a topic's one pick). */
    featured?: boolean;
    /** A row: the picture beside the words (a topic's list on a phone). */
    row?: boolean;
  }

  const { piece, access, orgSlug, sizes, shape, featured = false, row = false }: Props = $props();

  /** One card size per row: each kind keeps its own shape. */
  const SHAPE: Record<PieceType, '16:9' | '1:1'> = {
    video: '16:9',
    audio: '1:1',
    written: '16:9',
  };
</script>

<ContentCard
  variant={featured ? 'featured' : 'grid'}
  shape={shape ?? SHAPE[piece.contentType]}
  {sizes}
  layout={row ? 'row' : 'default'}
  chrome="transparent"
  id={piece.id}
  title={piece.title}
  thumbnail={piece.thumbnail}
  contentType={piece.contentType === 'written' ? 'article' : piece.contentType}
  duration={piece.durationSeconds}
  creator={piece.creator.name ? { displayName: piece.creator.name } : undefined}
  {...cardTakes(piece, access)}
  href={buildContentUrl(page.url, {
    slug: piece.slug,
    id: piece.id,
    organizationSlug: piece.organizationSlug ?? orgSlug,
  })}
/>
