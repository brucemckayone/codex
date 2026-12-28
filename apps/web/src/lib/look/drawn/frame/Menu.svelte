<!--
  @component The phone's Menu: a whole screen of the places, each with what is
  there, then Membership, You and the Studio, the light, and the way out. From 1024 the
  panel says all of it, and an open Menu closes.

  It is a step of the browser's history (the org layout's `setShown`), so Back
  puts it away before it leaves the page. A place that is pressed takes that
  step back first (`./out-of-menu`): one Back from there is the page they were
  on, and the next one leaves it.

  The app's shared Dialog holds it (the keyboard stays in it, Escape closes it,
  the focus goes back to its button), as wide as the screen. That is drawn at
  the end of the page, outside the org layout, so `.dr-menu` brings its own
  paper and type.
-->
<script lang="ts">
  import { subscriptionStatusGrantsAccess } from '@codex/constants';
  import { MediaQuery } from 'svelte/reactivity';
  import { page } from '$app/state';
  import { signOut } from '$lib/auth/sign-out';
  import { subscriptionCollection, useLiveQuery } from '$lib/collections';
  import type { SubscriptionItem } from '$lib/collections/subscription';
  import { markedUrl } from '$lib/components/layout/marked-url';
  import * as Dialog from '$lib/components/ui/Dialog';
  import type { LayoutUser, SubscriptionTier } from '$lib/types';
  import { formatPriceSaid } from '$lib/utils/format';
  import { useStudioAccess } from '$lib/utils/studio-access.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Dot from './Dot.svelte';
  import Mark from './Mark.svelte';
  import { nowhere, outOfMenu } from './out-of-menu';
  import { drawnPlaces, placeAt } from './places';
  import ThemeButton from './ThemeButton.svelte';

  interface Props {
    id: string;
    org: { id: string; name: string };
    /** Whoever has a studio has its line here. */
    user?: LayoutUser | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** It is left for another site: it closes without going back in the history. */
    onleave: () => void;
    /** What the space sells, streamed. */
    plans?: Promise<{ tiers: readonly SubscriptionTier[] }>;
    membership?: boolean;
    /** A payment needs them. */
    due?: boolean;
  }

  const { id, org, user = null, open, onOpenChange, onleave, plans, membership = true, due = false }: Props = $props();

  const wide = new MediaQuery('(min-width: 64rem)', false);
  $effect(() => {
    if (open && wide.current) onOpenChange(false);
  });

  const studio = useStudioAccess(() => ({ user, url: page.url }));
  const places = drawnPlaces();
  const path = $derived(markedUrl().pathname);
  const at = $derived(placeAt(places, path));

  let left = $state(false);
  $effect(() => {
    if (open) left = false;
  });
  function leave(event: MouseEvent) {
    left = outOfMenu(event, { shut: () => onOpenChange(false), onleave });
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
  /** One that is held and opens nothing (paused) is neither named nor sold to them again. */
  const membershipLine = $derived(
    due
      ? m.drawn_due()
      : mine && subscriptionStatusGrantsAccess(mine.status)
        ? mine.tier.name
        : cheapest && !mine
          ? m.drawn_menu_membership_offer({ name: cheapest.name, price: formatPriceSaid(cheapest.priceMonthly) })
          : m.drawn_menu_membership()
  );
</script>

{#snippet way(href: string, label: string, line: string, current: boolean, dotted = false)}
  <li>
    <a {href} aria-current={current ? 'page' : undefined} onclickcapture={leave}>
      <b><span class="ink-under">{label}</span>{#if dotted}<Dot kind="due" />{/if}</b>
      <span>{line}</span>
    </a>
  </li>
{/snippet}

<Dialog.Root bind:open={() => open, (next) => next !== open && onOpenChange(next)} closeFocus={left ? nowhere : undefined}>
  <Dialog.Content {id} variant="drawer" maxWidth="100vw" flush edge={false} closeButton={false} surface="base" overlay="dim">
    <Dialog.Header><Dialog.Title class="sr-only">{m.drawn_menu()}</Dialog.Title></Dialog.Header>
    <Dialog.Body>
      <div class="dr-menu">
        <div class="dr-menu__top">
          <span class="dr-me"><Mark /><span>{org.name}</span></span>
          <button type="button" class="dr-burger" data-shut onclick={() => onOpenChange(false)}><i aria-hidden="true"></i><span>{m.common_close()}</span></button>
        </div>
        <nav aria-label={m.drawn_places()}>
          <ul>
            {#each places as place, i (place.href)}
              {@render way(place.href, place.label, place.line, i === at)}
            {/each}
            <!-- And where the space sells none, but a payment of theirs is held: a portal's plan has its card there. -->
            {#if membership || due}{@render way('/membership', m.membership_title_none(), membershipLine, path === '/membership', due)}{/if}
            {@render way('/you', m.frame_you(), m.you_settings(), path === '/you')}
            {#if studio.canAccessStudio}{@render way(studio.studioHref, m.nav_studio(), m.drawn_you_studio_line(), false)}{/if}
          </ul>
        </nav>
        <div class="dr-menu__end">
          <ThemeButton class="dr-menu__out" />
          <button type="button" class="dr-menu__out" onclick={() => signOut()}><Icon name="out" />{m.you_sign_out()}</button>
        </div>
      </div>
    </Dialog.Body>
  </Dialog.Content>
</Dialog.Root>
