<!--
  @component Under something the org picked: what one press does. Open to
  them, it plays here (a read opens); else the way to have it, in words. A
  price is the checkout itself (`Buy`): one press is enough.
-->
<script lang="ts">
  import { pickCta } from '$lib/for-you/org';
  import { type Takes, takesOf } from '$lib/for-you/takes';
  import type { ForYouAccess, ForYouPiece, ForYouRead } from '$lib/for-you/types';
  import { formatPriceSaid } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import { HOLDS_NOTHING, opensTo, playableOf } from '../piece';
  import Buy from './Buy.svelte';
  import { playsHere } from './playing.svelte';

  interface Props {
    piece: ForYouPiece;
    href: string;
    access: ForYouRead<ForYouAccess>;
  }

  const { piece, href, access }: Props = $props();

  // What they hold could not be read: only what is open to everyone is promised.
  const takes = $derived<Takes>(takesOf(piece, access.ok ? access.value : HOLDS_NOTHING));
  const open = $derived(opensTo(piece, access));
  const here = playsHere(() => (open ? playableOf(piece, href) : null));

  const buys = $derived(access.ok && takes.kind === 'price');

  const way = $derived.by(() => {
    if (open) return { href, words: pickCta({ kind: 'piece', piece, topUp: false }) };
    if (!access.ok) return { href, words: m.drawn_pick_page() };
    if (takes.kind === 'price') return { href, words: m.drawn_pick_keep({ price: formatPriceSaid(takes.cents) }) };
    if (takes.kind === 'followers') return { href, words: m.drawn_pick_join() };
    return { href: '/pricing', words: m.drawn_pick_member() };
  });
</script>

{#if here.id}
  <button class="fy-v ink-under" type="button" data-play-id={here.id} onclick={(event) => here.press(event)}>
    {here.playing ? m.drawn_pause() : way.words}<span class="hid">{m.drawn_portal_of({ title: piece.title })}</span>
  </button>
{:else if buys}
  <Buy contentId={piece.id} words={way.words} of={piece.title} class="fy-v ink-under" box="fy-v__buy" />
{:else}
  <a class="fy-v ink-under" href={way.href}>{way.words}<span class="hid">{m.drawn_portal_of({ title: piece.title })}</span></a>
{/if}
