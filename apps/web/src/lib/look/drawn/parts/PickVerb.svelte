<!--
  @component Under something the org picked: what one press does. Open to
  them, it plays here (a read opens); else the way to have it, in words.
-->
<script lang="ts">
  import { pickCta } from '$lib/for-you/org';
  import { type Takes, takesOf } from '$lib/for-you/takes';
  import type { ForYouAccess, ForYouPiece, ForYouRead } from '$lib/for-you/types';
  import { formatPrice } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import { HOLDS_NOTHING, playableOf } from '../piece';
  import { playsHere } from './playing.svelte';

  interface Props {
    piece: ForYouPiece;
    href: string;
    access: ForYouRead<ForYouAccess>;
  }

  const { piece, href, access }: Props = $props();

  // What they hold could not be read: only what is open to everyone is promised.
  const takes = $derived<Takes>(takesOf(piece, access.ok ? access.value : HOLDS_NOTHING));
  const open = $derived(takes.kind === 'open' || takes.kind === 'bought');
  const here = playsHere(() => (open ? playableOf(piece, href) : null));

  const way = $derived.by(() => {
    if (open) return { href, words: pickCta({ kind: 'piece', piece, topUp: false }) };
    if (!access.ok) return { href, words: m.drawn_pick_page() };
    if (takes.kind === 'price') return { href, words: m.drawn_pick_keep({ price: formatPrice(takes.cents) }) };
    if (takes.kind === 'followers') return { href, words: m.drawn_pick_join() };
    return { href: '/pricing', words: m.drawn_pick_member() };
  });
</script>

{#if here.id}
  <button class="fy-v ink-under" type="button" data-play-id={here.id} onclick={(event) => here.press(event)}>
    {here.playing ? m.drawn_pause() : way.words}<span class="hid">{m.drawn_portal_of({ title: piece.title })}</span>
  </button>
{:else}
  <a class="fy-v ink-under" href={way.href}>{way.words}<span class="hid">{m.drawn_portal_of({ title: piece.title })}</span></a>
{/if}
