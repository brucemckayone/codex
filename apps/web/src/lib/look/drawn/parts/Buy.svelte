<!--
  @component One press that pays for a piece: the checkout itself, as a form,
  so it works with no script. A line that drops keeps the page, and a refusal
  is said in plain words, never the worker's own.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { toast } from '$lib/components/ui/Toast';
  import { createCheckout } from '$lib/remote/checkout.remote';
  import { keepPage } from '$lib/utils/remote-form';
  import * as m from '$paraglide/messages';

  interface Props {
    contentId: string;
    words: string;
    /** Whose it is, for a screen reader: a row has many of these. */
    of?: string;
    class?: string;
    /** The form's own. */
    box?: string;
    /** Where somebody comes back to who does not pay: this page, unless it is open over another. */
    back?: string;
  }

  const { contentId, words, of, class: name = 'dr-btn', box, back }: Props = $props();
  const uid = $props.id();

  /**
   * This one's own checkout, by where it is drawn and not by the piece: a form
   * object takes one `<form>`, and a piece can be on the page twice while a
   * page is held over another.
   */
  const buy = createCheckout.for(uid);
  const form = keepPage(buy);
  const buying = $derived(buy.pending > 0);

  $effect(() => {
    const { result } = buy;
    if (!result || result.success !== false || buying) return;
    toast.error(result.code === 'ALREADY_PURCHASED' ? m.checkout_refusal_owned() : m.checkout_refusal_problem());
  });
</script>

<form class={box} {...form}>
  <input type="hidden" name="contentId" value={contentId} />
  <input type="hidden" name="cancelUrl" value={back ?? page.url.href} />
  <!-- Said to be off while it waits, never `disabled`: that would drop the focus. A second press asks for nothing. -->
  <button class={name} type="submit" aria-disabled={buying} onclick={(event) => buying && event.preventDefault()}>
    {buying ? m.common_loading() : words}{#if of}<span class="hid">{m.drawn_portal_of({ title: of })}</span>{/if}
  </button>
</form>
