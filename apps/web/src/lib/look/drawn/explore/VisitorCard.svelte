<!-- @component A piece as a card, for somebody who has not joined: what it is, how it is had, and in some rows a line about it. -->
<script lang="ts">
  import { page } from '$app/state';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { Piece } from '$lib/kinds/filters';
  import { forYouPieceOf } from '$lib/org-copy/views/for-you';
  import Card from '../parts/Card.svelte';
  import { cardOf, pieceHref } from '../piece';
  import { visitorHow } from './visitor';

  interface Props {
    piece: Piece;
    org: { slug: string };
    access: ForYouRead<ForYouAccess>;
    signedIn: boolean;
    about?: string;
    eager?: boolean;
    sizes?: string;
  }

  const { piece, org, access, signedIn, about, eager = false, sizes }: Props = $props();
  const row = $derived(forYouPieceOf(piece));
</script>

<Card {...cardOf(row)} href={pieceHref(page.url, row, org.slug)} how={visitorHow(piece, access, signedIn)} {eager} {sizes} />
{#if about}<p class="xv-d">{about}</p>{/if}
