<!--
  @component Back from paying for a portal, in the drawn look: the same
  states, checks and promises as today's page, from the same module
  (`$lib/checkout/portal-arrival`); only the drawing is its own. Its engraving
  stands ajar while they wait. It never opens here: the load sends them inside
  the moment it is theirs.

  One thing is said otherwise. When the asks run out nobody has heard whether
  the payment went through, so this never says that it did.
-->
<script module lang="ts">
  import sheet from '../styles/paid.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { type PortalArrivalGiven, portalArrival } from '$lib/checkout/portal-arrival.svelte';
  import type { PlaceSets } from '$lib/org-copy/place-sets';
  import { supportMailto } from '$lib/utils/support-mailto';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import OneWord from '../parts/OneWord.svelte';

  interface Props {
    data: PortalArrivalGiven & { checkoutPath: string; libraryPath: string };
    /** The portal's own, in its address. */
    slug: string;
    org: { id: string; slug: string; name: string };
    /** The frame's sets: its engraving, where they are held already. Never asked for. */
    sets: PlaceSets;
    paymentHistoryUrl: string;
  }

  const { data, slug, org, sets, paymentHistoryUrl }: Props = $props();

  const arrival = portalArrival(() => data);
  const view = $derived(arrival.view);
  const notice = $derived(arrival.notice);

  const said = $derived.by((): { title: string; lines: string[] } => {
    if (notice) {
      return { title: notice.title, lines: [notice.body, ...(notice.changePlanHint ? [notice.changePlanHint] : [])] };
    }
    switch (view) {
      case 'inactive':
        return { title: m.checkout_inactive_title(), lines: [] };
      case 'unrecorded':
        return { title: m.checkout_not_recorded_title(), lines: [m.checkout_not_recorded_description()] };
      case 'unasked':
        return { title: m.drawn_paid_unasked(), lines: [m.drawn_paid_unasked_say({ title: data.courseTitle })] };
      case 'late':
        return { title: m.drawn_paid_not_yet(), lines: [m.drawn_paid_not_yet_say()] };
      default:
        return { title: m.drawn_paid_finding(), lines: [m.drawn_paid_portal_say()] };
    }
  });

  let lost = $state(false);
  const art = $derived.by(() => {
    if (lost || view === 'inactive') return null;
    const portals = sets.now('catalogue')?.portals;
    const found = portals?.ok ? portals.value.find((one) => one.slug === slug) : null;
    return found && (found.coverEngraving || found.coverImageUrl) ? found : null;
  });
  const again = $derived(view === 'late' ? { checking: arrival.checking, press: arrival.checkAgain } : null);
</script>

<svelte:head>
  <title>{said.title} | {org.name}</title>
  <!-- Each visit has an address of its own. -->
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#snippet picture()}
  <span class="ow__gate">
    <Engraving engraving={art?.coverEngraving} cover={art?.coverImageUrl} eager sizes="(min-width: 64rem) 40rem, 92vw" onlost={() => (lost = true)} />
  </span>
{/snippet}

{#snippet library()}
  <a class="ow__q ink-under" href={data.libraryPath}>{m.checkout_success_go_to_library()}</a>
{/snippet}

<OneWord
  title={said.title}
  lines={said.lines}
  waiting={view === 'confirming'}
  about={view === 'confirming' || view === 'late' || view === 'unrecorded' ? { name: data.courseTitle } : null}
  picture={art ? picture : null}
  ajar={view !== 'notice' && view !== 'unasked'}
  {again}
>
  {#if notice}
    <a class="dr-btn" href={notice.goTo.href}>{notice.goTo.label}</a>
    {#if notice.changePlanHint}
      <a class="ow__q ink-under" href="/pricing">{m.subscription_duplicate_change_plan()}</a>
    {/if}
  {:else if view === 'inactive'}
    <a class="dr-btn" href={paymentHistoryUrl}>{m.checkout_inactive_payment_history()}</a>
  {:else if view === 'unrecorded'}
    <!-- The subject has the reference, so support can match it. -->
    <a class="dr-btn" href={supportMailto(`Checkout help, reference ${arrival.reference}`)}>{m.checkout_contact_support()}</a>
    {@render library()}
  {:else if view === 'unasked'}
    <a class="dr-btn" href={data.checkoutPath}>{m.drawn_paid_unasked_do()}</a>
  {:else if view === 'late'}
    {@render library()}
  {/if}
</OneWord>
