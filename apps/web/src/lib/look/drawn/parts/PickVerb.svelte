<!--
  @component Under something the org picked: what one press does. Open to
  them, it plays here (a read opens); else the way to have it, in words. A
  price is the checkout itself, as on today's pick (`ForYouPickCard`): the
  same form, so it works with no script, and one press is enough.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { toast } from '$lib/components/ui/Toast';
  import { pickCta } from '$lib/for-you/org';
  import { type Takes, takesOf } from '$lib/for-you/takes';
  import type { ForYouAccess, ForYouPiece, ForYouRead } from '$lib/for-you/types';
  import { createCheckout } from '$lib/remote/checkout.remote';
  import { formatPriceSaid } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import { HOLDS_NOTHING, opensTo, playableOf } from '../piece';
  import { playsHere } from './playing.svelte';

  interface Props {
    piece: ForYouPiece;
    href: string;
    access: ForYouRead<ForYouAccess>;
  }

  const { piece, href, access }: Props = $props();
  const uid = $props.id();

  // What they hold could not be read: only what is open to everyone is promised.
  const takes = $derived<Takes>(takesOf(piece, access.ok ? access.value : HOLDS_NOTHING));
  const open = $derived(opensTo(piece, access));
  const here = playsHere(() => (open ? playableOf(piece, href) : null));

  /**
   * This one's own checkout, by where it is drawn and not by the piece: a form
   * object takes one `<form>`, and a piece can be on the page twice while a
   * page is held over another.
   */
  const buy = $derived(access.ok && takes.kind === 'price' ? createCheckout.for(uid) : null);
  const buying = $derived((buy?.pending ?? 0) > 0);

  /**
   * Kit puts its error page in place of the whole page when a form's request
   * fails: on a line that dropped, For you was gone. Said here, and they are
   * where they were.
   */
  const form = $derived(
    buy?.enhance(async ({ submit }) => {
      try {
        await submit();
      } catch {
        toast.error(m.checkout_refusal_problem());
      }
    })
  );

  // A refusal in plain words, never the worker's own message.
  $effect(() => {
    const result = buy?.result;
    if (!result || result.success !== false || buying) return;
    toast.error(result.code === 'ALREADY_PURCHASED' ? m.checkout_refusal_owned() : m.checkout_refusal_problem());
  });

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
{:else if buy}
  <form class="fy-v__buy" {...form}>
    <input type="hidden" name="contentId" value={piece.id} />
    <input type="hidden" name="cancelUrl" value={page.url.href} />
    <!-- Said to be off while it waits, never `disabled`: that would drop the focus. A second press asks for nothing. -->
    <button class="fy-v ink-under" type="submit" aria-disabled={buying} onclick={(event) => buying && event.preventDefault()}>
      {buying ? m.common_loading() : way.words}<span class="hid">{m.drawn_portal_of({ title: piece.title })}</span>
    </button>
  </form>
{:else}
  <a class="fy-v ink-under" href={way.href}>{way.words}<span class="hid">{m.drawn_portal_of({ title: piece.title })}</span></a>
{/if}
