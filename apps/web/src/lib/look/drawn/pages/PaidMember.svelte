<!--
  @component Back from paying for a membership, in the drawn look: the same
  states, checks and promises as today's page, from the same module
  (`$lib/checkout/member-arrival`); only the drawing is its own.

  Once it stands: "You are a member.", and under it what the plan opens, as
  pictures, each opening in its turn. Its styles are Membership's.
-->
<script module lang="ts">
  import sheet from '../styles/membership.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { type MemberArrivalGiven, memberArrival } from '$lib/checkout/member-arrival.svelte';
  import type { PlaceSets } from '$lib/org-copy/place-sets';
  import type { OrgCatalogue } from '$lib/org-copy/sets';
  import * as m from '$paraglide/messages';
  import Opens from '../membership/Opens.svelte';
  import { heldOf } from '../membership/opens';
  import { readHeldAgain } from '../paid/held-again.svelte';
  import OneWord from '../parts/OneWord.svelte';
  import { planHolds } from '../plan-holds';
  import { capital } from '../say';

  interface Props extends MemberArrivalGiven {
    org: { id: string; slug: string; name: string };
    /** The frame's sets: what the plan opens is counted and drawn from them. */
    sets: PlaceSets;
  }

  const { verification, verifyFailed, org, sets }: Props = $props();
  const uid = $props.id();

  const arrival = memberArrival(() => ({ verification, verifyFailed }));
  const view = $derived(arrival.view);
  const subscription = $derived(arrival.subscription);
  readHeldAgain(() => org, () => view === 'complete');

  // How many it opens. Read only once it stands: nothing else is asked for while a payment is waited for.
  let catalogue = $state.raw<OrgCatalogue | undefined>(undefined);
  $effect(() => {
    if (view !== 'complete') return;
    let gone = false;
    void sets.later('catalogue').then((read) => {
      if (!gone) catalogue = read;
    });
    return () => {
      gone = true;
    };
  });
  const opened = $derived.by(() => {
    if (!subscription) return '';
    const held = capital(heldOf(catalogue, subscription.tierId));
    if (!held) return m.drawn_paid_member_plan({ tier: subscription.tierName });
    const holds = planHolds(catalogue, subscription.tierId);
    return holds && holds.pieces.length + holds.portals.length === 1
      ? m.drawn_paid_member_held_one({ held })
      : m.drawn_paid_member_held({ held });
  });

  const said = $derived.by((): { title: string; lines: string[] } => {
    switch (view) {
      case 'complete':
        return { title: m.drawn_paid_member(), lines: [opened] };
      case 'duplicate':
        return {
          title: m.subscription_duplicate_title({
            org: subscription?.organizationName ?? org.name,
            tier: arrival.kept?.tierName ?? '',
          }),
          lines: [
            m.subscription_duplicate_description(),
            ...(arrival.otherTierName ? [m.subscription_duplicate_change_plan_hint({ tier: arrival.otherTierName })] : []),
          ],
        };
      case 'confirming':
        return { title: m.drawn_paid_finding(), lines: [m.drawn_paid_finding_say()] };
      case 'expired':
        return { title: m.drawn_paid_expired(), lines: [m.drawn_paid_expired_say()] };
      case 'error':
        return { title: m.drawn_paid_unread(), lines: [m.drawn_paid_unread_say()] };
      case 'late':
        return { title: m.checkout_late_title(), lines: [m.checkout_late_description()] };
      default:
        return { title: m.drawn_paid_not_yet(), lines: [m.drawn_paid_not_yet_say()] };
    }
  });
  const again = $derived(
    view === 'late' || view === 'almost' ? { checking: arrival.checking, press: arrival.checkAgain } : null
  );
  const joined = $derived(view === 'complete' && subscription ? subscription : null);
</script>

<svelte:head>
  <title>{said.title} | {org.name}</title>
  <!-- Each visit has an address of its own. -->
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#snippet opens()}
  <div class="mb mb--joined">
    {#each joined ? [joined] : [] as plan (plan.tierId)}
      <Opens id="{uid}-opens" {sets} {org} tier={{ id: plan.tierId, name: plan.tierName }} joined />
    {/each}
  </div>
{/snippet}

<OneWord title={said.title} lines={said.lines} waiting={view === 'confirming'} {again} below={joined ? opens : null}>
  {#if view === 'complete'}
    <a class="dr-btn" href="/library">{m.checkout_success_go_to_library()}</a>
    <a class="ow__q ink-under" href="/membership">{m.membership_page_title()}</a>
  {:else if view === 'duplicate'}
    <a class="dr-btn" href="/">{m.checkout_duplicate_go_to({ name: subscription?.organizationName ?? org.name })}</a>
    {#if arrival.otherTierName}
      <a class="ow__q ink-under" href="/pricing">{m.subscription_duplicate_change_plan()}</a>
    {/if}
  {:else if view === 'expired'}
    <a class="dr-btn" href="/pricing">{m.drawn_step_start_again()}</a>
  {:else if view === 'error'}
    <a class="dr-btn" href="/library">{m.checkout_success_go_to_library()}</a>
  {:else if again}
    <a class="ow__q ink-under" href="/library">{m.checkout_success_go_to_library()}</a>
  {/if}
</OneWord>
