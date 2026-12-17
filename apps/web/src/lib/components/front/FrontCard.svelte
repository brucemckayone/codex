<!--
  @component FrontCard

  A piece on the Front, as the org's own card style draws it (H `card`; epic
  2: the brand's second setting reaches every card). On the Front a free
  piece's action is its preview ("Play a preview"): a button above the
  card's link, which still opens the piece. Its badge says what it is to a
  visitor ("Free").

  The plain style (`today`) keeps its own card and its own words: it has no
  action slot to name, so its card opens the piece.
-->
<script lang="ts">
  import { contentToCard } from '$lib/card-styles/adapters';
  import { getCardStyleContext } from '$lib/card-styles/context';
  import { ContentCard } from '$lib/components/ui/ContentCard';
  import { StyledCard } from '$lib/components/ui/StyledCard';
  import type { FrontPiece } from '$lib/front/front-model';
  import { getThumbnailUrl } from '$lib/utils/image';

  interface Props {
    piece: FrontPiece;
    href: string;
    /** H's `featured` card (the lead of three). */
    big?: boolean;
    /** Its description under the title (off in the lead's two small ones). */
    desc?: boolean;
    badge?: string;
    cta?: string;
    onplay?: (piece: FrontPiece, from: HTMLElement) => void;
  }

  const { piece, href, big = false, desc = true, badge, cta, onplay }: Props = $props();

  const style = getCardStyleContext();
  const kind = $derived(piece.kind);
  const thumbnail = $derived(piece.image ? getThumbnailUrl(piece.image.src, 'md') : null);
  const sizes = $derived(big ? '(min-width: 48rem) 60vw, 90vw' : '(min-width: 48rem) 25vw, 76vw');

  const card = $derived.by(() => {
    if (style.style === 'today') return null;
    const base = contentToCard({
      variant: big ? 'featured' : 'grid',
      title: piece.title,
      href,
      thumbnail,
      sizes,
      description: desc ? piece.desc : null,
      contentType: kind,
      duration: piece.seconds,
      creator: piece.by ? { displayName: piece.by } : undefined,
      category: piece.topic,
      contentAccessType: piece.access === 'free' ? 'free' : null,
    });
    return {
      ...base,
      // The preview's words only with a preview to play: an article keeps its own.
      ...(cta && piece.preview ? { cta } : {}),
      ...(badge ? { badge: { label: badge } } : {}),
    };
  });

  const play = $derived(
    onplay && piece.preview
      ? { id: piece.id, onclick: (from: HTMLElement) => onplay(piece, from) }
      : undefined
  );
</script>

{#if card}
  <StyledCard {card} style={style.style} vars={style.vars} {play} />
{:else}
  <ContentCard
    variant={big ? 'featured' : 'grid'}
    id={piece.id}
    title={piece.title}
    {thumbnail}
    {sizes}
    description={desc ? piece.desc : null}
    contentType={kind}
    duration={piece.seconds}
    creator={piece.by ? { displayName: piece.by } : undefined}
    category={piece.topic}
    contentAccessType={piece.access === 'free' ? 'free' : null}
    {href}
  />
{/if}
