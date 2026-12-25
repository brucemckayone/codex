<!--
  @component A piece as a card, on Explore and in a topic: what it is, how far
  they are in it, how it is had when it is not open to them, and its menu.
-->
<script lang="ts">
  import { page } from '$app/state';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { Piece } from '$lib/kinds/filters';
  import { forYouPieceOf } from '$lib/org-copy/views/for-you';
  import Card from '../parts/Card.svelte';
  import CardMenu from '../parts/CardMenu.svelte';
  import { cardOf, choicesFor, pieceHref, playableOf } from '../piece';
  import { howPiece } from '../say';
  import type { Where } from './been';

  interface Props {
    piece: Piece;
    org: { id: string; slug: string };
    access: ForYouRead<ForYouAccess>;
    where: Where;
    /** It is to be carried on from here: a press plays it, and it says what is left. */
    carry?: boolean;
    level?: 2 | 3 | 4;
    sizes?: string;
    eager?: boolean;
  }

  const { piece, org, access, where, carry = false, level = 3, sizes, eager = false }: Props = $props();

  const row = $derived(forYouPieceOf(piece));
  const href = $derived(pieceHref(page.url, row, org.slug));
  const at = $derived(where.begun.get(piece.id) ?? null);
</script>

<Card
  {...cardOf(row)}
  {href}
  how={howPiece(row, access)}
  {at}
  finished={where.finished.has(piece.id)}
  carry={carry && at !== null ? { left: where.left.get(piece.id) ?? '', plays: playableOf(row, href) } : null}
  {level}
  {sizes}
  {eager}
>
  {#snippet menu()}
    <CardMenu title={piece.title} of={() => choicesFor(row, href, org, access)} />
  {/snippet}
</Card>
