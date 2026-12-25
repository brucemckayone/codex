<!--
  @component Back from paying for a piece, in the drawn look: the same states,
  checks and promises as `$lib/components/ui/CheckoutSuccess`, from the same
  module (`$lib/checkout/piece-arrival`); only the drawing is its own.

  Where the owner has settled what a state says (received, late, "we're on
  it", paid twice, no longer active), it says it in those words.
-->
<script module lang="ts">
  import sheet from '../styles/paid.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { type PieceArrivalGiven, pieceArrival } from '$lib/checkout/piece-arrival.svelte';
  import { formatPriceSaid } from '$lib/utils/format';
  import { supportMailto } from '$lib/utils/support-mailto';
  import * as m from '$paraglide/messages';
  import { readHeldAgain } from '../paid/held-again.svelte';
  import OneWord from '../parts/OneWord.svelte';
  import Photo from '../parts/Photo.svelte';

  interface Props extends PieceArrivalGiven {
    contentUrl: string;
    browseUrl: string;
    libraryUrl: string;
    paymentHistoryUrl: string;
    /** The space's name, after the page's own in its title. */
    titleSuffix: string;
    org: { id: string; slug: string };
  }

  const {
    verification,
    verifyFailed,
    unlock,
    contentUrl,
    browseUrl,
    libraryUrl,
    paymentHistoryUrl,
    titleSuffix,
    org,
  }: Props = $props();

  const arrival = pieceArrival(() => ({ verification, verifyFailed, unlock }));
  const view = $derived(arrival.view);
  const content = $derived(arrival.content);
  readHeldAgain(() => org, () => view === 'unlocked');

  const kind = $derived(
    content?.contentType === 'audio' || content?.contentType === 'written' ? content.contentType : 'video'
  );
  const verb = $derived(
    kind === 'audio' ? m.drawn_paid_listen() : kind === 'written' ? m.drawn_paid_read() : m.drawn_paid_watch()
  );

  const said = $derived.by((): { title: string; lines: string[] } => {
    switch (view) {
      case 'unlocked':
        return { title: m.drawn_paid_yours(), lines: [m.drawn_paid_kept()] };
      case 'arriving':
        return { title: m.checkout_arrival_title(), lines: [m.drawn_paid_opening()] };
      case 'late':
        return { title: m.checkout_late_title(), lines: [m.checkout_late_description()] };
      case 'unrecorded':
        return { title: m.checkout_not_recorded_title(), lines: [m.checkout_not_recorded_description()] };
      case 'duplicate':
        return {
          title: m.checkout_duplicate_title({ item: content?.title ?? '' }),
          lines: [m.checkout_duplicate_description()],
        };
      case 'inactive':
        return { title: m.checkout_inactive_title(), lines: [] };
      case 'expired':
        return { title: m.drawn_paid_expired(), lines: [m.drawn_paid_expired_say()] };
      case 'error':
        return { title: m.drawn_paid_unread(), lines: [m.drawn_paid_unread_say()] };
      case 'confirming':
        return { title: m.drawn_paid_finding(), lines: [m.drawn_paid_finding_say()] };
      default:
        return { title: m.drawn_paid_not_yet(), lines: [m.drawn_paid_not_yet_say()] };
    }
  });

  /** A payment Stripe took: what was bought stands beside the words. */
  const taken = $derived(['arriving', 'unlocked', 'late', 'unrecorded'].includes(view));
  const pictured = $derived(content && (taken || view === 'duplicate') ? content : null);
  const about = $derived(
    taken && content
      ? {
          name: content.title,
          note: arrival.amountCents ? m.drawn_paid_sum({ price: formatPriceSaid(arrival.amountCents) }) : null,
        }
      : null
  );
  const again = $derived(
    view === 'late' || view === 'almost' ? { checking: arrival.checking, press: arrival.checkAgain } : null
  );
</script>

<svelte:head>
  <title>{said.title} | {titleSuffix}</title>
  <!-- Each visit has an address of its own. -->
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#snippet picture()}
  <Photo src={pictured?.thumbnailUrl} {kind} eager sizes="(min-width: 64rem) 40rem, 92vw" />
{/snippet}

{#snippet library()}
  <a class="ow__q ink-under" href={libraryUrl}>{m.checkout_success_go_to_library()}</a>
{/snippet}

<OneWord
  title={said.title}
  lines={said.lines}
  waiting={view === 'confirming' || view === 'arriving'}
  {about}
  picture={pictured ? picture : null}
  ajar={view !== 'unlocked' && view !== 'duplicate'}
  {again}
>
  {#if view === 'unlocked'}
    <a class="dr-btn" href={contentUrl}>{verb}</a>
    <a class="ow__q ink-under" href={browseUrl}>{m.drawn_paid_explore()}</a>
  {:else if view === 'arriving'}
    <!-- Here already, and it opens with the picture. -->
    <span class="dr-btn" aria-disabled="true">{verb}</span>
  {:else if view === 'unrecorded'}
    <!-- The subject has the reference, so support can match it. -->
    <a class="dr-btn" href={supportMailto(`Checkout help, reference ${arrival.reference}`)}>{m.checkout_contact_support()}</a>
    {@render library()}
  {:else if view === 'duplicate'}
    <a class="dr-btn" href={contentUrl}>{m.checkout_duplicate_go_to({ name: content?.title ?? '' })}</a>
  {:else if view === 'inactive'}
    <a class="dr-btn" href={paymentHistoryUrl}>{m.checkout_inactive_payment_history()}</a>
  {:else if view === 'expired'}
    <a class="dr-btn" href={browseUrl}>{m.drawn_step_start_again()}</a>
  {:else if view === 'error'}
    <a class="dr-btn" href={libraryUrl}>{m.checkout_success_go_to_library()}</a>
  {:else if again}
    {@render library()}
  {/if}
</OneWord>
