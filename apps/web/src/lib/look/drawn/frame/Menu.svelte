<!--
  @component The phone's Menu: a whole screen of the places, each with what is
  there, then Membership and You, the light, and the way out. From 1024 the
  panel says all of it, and an open Menu closes.

  It is a step of the browser's history (the org layout's `setShown`), so Back
  puts it away before it leaves the page; a place that is pressed goes on top
  of that step (`onleave`).
-->
<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { signOut } from '$lib/auth/sign-out';
  import { subscriptionCollection, useLiveQuery } from '$lib/collections';
  import type { SubscriptionItem } from '$lib/collections/subscription';
  import { markedUrl } from '$lib/components/layout/marked-url';
  import type { SubscriptionTier } from '$lib/types';
  import { formatPrice } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Dot from './Dot.svelte';
  import Mark from './Mark.svelte';
  import { drawnPlaces, placeAt } from './places';
  import ThemeButton from './ThemeButton.svelte';

  interface Props {
    id: string;
    org: { id: string; name: string };
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** A place in it was pressed: it closes, and the new page goes on top. */
    onleave: () => void;
    /** What the space sells, streamed. */
    plans?: Promise<{ tiers: readonly SubscriptionTier[] }>;
    membership?: boolean;
    /** A payment needs them. */
    due?: boolean;
  }

  const { id, org, open, onOpenChange, onleave, plans, membership = true, due = false }: Props = $props();

  let dialog = $state<HTMLDialogElement | null>(null);
  const wide = new MediaQuery('(min-width: 64rem)', false);

  $effect(() => {
    if (!dialog || dialog.open === open) return;
    if (open) dialog.showModal();
    else dialog.close();
  });
  // The page behind it stays where it is.
  $effect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = '';
    };
  });
  $effect(() => {
    if (open && wide.current) onOpenChange(false);
  });

  const places = drawnPlaces();
  const path = $derived(markedUrl().pathname);
  const at = $derived(placeAt(places, path));

  function leave() {
    onleave();
    onOpenChange(false);
  }

  // ── What Membership says: their plan, or what one costs ──
  const plansHeld = useLiveQuery((q) => q.from({ sub: subscriptionCollection }), undefined, {
    ssrData: [] as SubscriptionItem[],
  });
  const mine = $derived(
    ((plansHeld.data ?? []) as SubscriptionItem[]).find((item) => item.organizationId === org.id)
  );
  let tiers = $state.raw<readonly SubscriptionTier[]>([]);
  $effect(() => {
    let live = true;
    void plans?.then((read) => {
      if (live) tiers = read.tiers;
    });
    return () => {
      live = false;
    };
  });
  const cheapest = $derived([...tiers].sort((a, b) => a.priceMonthly - b.priceMonthly)[0]);
  const membershipLine = $derived(
    due
      ? m.drawn_due()
      : mine
        ? mine.tier.name
        : cheapest
          ? m.drawn_menu_membership_offer({ name: cheapest.name, price: formatPrice(cheapest.priceMonthly) })
          : m.drawn_menu_membership()
  );
</script>

{#snippet way(href: string, label: string, line: string, current: boolean, dotted = false)}
  <li>
    <a {href} aria-current={current ? 'page' : undefined} onclick={leave}>
      <b><span class="ink-under">{label}</span>{#if dotted}<Dot kind="due" />{/if}</b>
      <span>{line}</span>
    </a>
  </li>
{/snippet}

<!-- Escape and the browser's own closing come through `onclose`. -->
<dialog class="dr-menu" {id} aria-label={m.drawn_menu()} bind:this={dialog} onclose={() => open && onOpenChange(false)}>
  <div class="dr-menu__top">
    <span class="dr-me"><Mark /><span>{org.name}</span></span>
    <button type="button" class="dr-burger" data-shut onclick={() => onOpenChange(false)}><i aria-hidden="true"></i><span>{m.common_close()}</span></button>
  </div>
  <nav aria-label={m.drawn_places()}>
    <ul>
      {#each places as place, i (place.href)}
        {@render way(place.href, place.label, place.line, i === at)}
      {/each}
      {#if membership}{@render way('/membership', m.membership_title_none(), membershipLine, path === '/membership', due)}{/if}
      {@render way('/you', m.frame_you(), m.you_settings(), path === '/you')}
    </ul>
  </nav>
  <div class="dr-menu__end">
    <ThemeButton class="dr-menu__out" />
    <button type="button" class="dr-menu__out" onclick={() => signOut()}><Icon name="out" />{m.you_sign_out()}</button>
  </div>
</dialog>
