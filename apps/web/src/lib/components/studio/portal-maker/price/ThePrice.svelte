<!--
  @component ThePrice

  The step where a creator says how people get in, and what they pay. Every
  change is only in the draft: nothing is written to the payments until the
  portal is published.

  WHAT IS WRONG with a price is asked of the one rule (`priceFaults`), and what
  the portal still needs of `portalNeeds`. This only says it.

  @prop maker  The portal being worked on
-->
<script lang="ts">
  import type { PortalDocPrice } from '@codex/shared-types';
  import { type PriceFault, priceFaults } from '@codex/validation/pure';
  import PlanGuidanceNote from '$lib/components/studio/plan-picker/PlanGuidanceNote.svelte';
  import PlanPicker from '$lib/components/studio/plan-picker/PlanPicker.svelte';
  import {
    itemGaps,
    joinNames,
    selectFromTier,
    tiersByPrice,
    toggleTierId,
  } from '$lib/components/studio/plan-picker/select-from-tier';
  import type { Maker } from '$lib/portal-maker/maker.svelte';
  import {
    comesIn,
    faultWords,
    setMonthly,
    turnOn,
    worthKnowing,
    yearOf,
  } from '$lib/portal-maker/price';
  import { planOff, planStays } from '$lib/portal-maker/plan-words';
  import { tierPathId } from '$lib/page-builder/offer-paths';
  import { payoutSetupHref } from '$lib/utils/connect-readiness';
  import * as m from '$paraglide/messages';
  import MoneyBox from './MoneyBox.svelte';
  import OwnWords from './OwnWords.svelte';
  import WayIn from './WayIn.svelte';
  import WherePeoplePay from './WherePeoplePay.svelte';

  interface Props {
    maker: Maker;
  }
  const { maker }: Props = $props();

  const price = $derived(maker.desk.doc.price);
  const { bought } = $derived(maker.people);
  const { plan } = $derived(maker);
  /** Another monthly or yearly price than it can be. */
  const stuck = $derived(maker.missing.find(({ key }) => key === 'plan'));
  /** What isn't a price, and stands in the way of any. */
  const FIRST = ['maker_left', 'payouts', 'payouts_space'];
  const first = $derived(maker.missing.filter(({ key }) => FIRST.includes(key)));
  const live = $derived(maker.live?.price);

  /** What was turned off here, so that it can be turned on again as it was. */
  let was = $state<Partial<PortalDocPrice>>({});

  const change = (made: (price: PortalDocPrice) => void, typing?: string) =>
    maker.desk.edit((doc) => made(doc.price), typing);

  const faults = $derived(priceFaults(price));
  function wrong(which: PriceFault['price']): string {
    const fault = faults.find((f) => f.price === which);
    return fault ? faultWords(fault, price) : '';
  }

  function switchOnce(on: boolean): void {
    if (!on) was = { ...was, once: price.once };
    change((p) => {
      if (on) turnOn(p, 'once', { once: was.once || live?.once });
      else p.once = null;
    });
  }
  function switchMonthly(on: boolean): void {
    if (!on) was = { ...was, monthly: price.monthly, yearly: price.yearly };
    const before = was.monthly ? was : live?.monthly ? live : plan.last;
    change((p) => {
      if (on) turnOn(p, 'monthly', { monthly: before?.monthly, yearly: before?.yearly });
      else {
        p.monthly = null;
        p.yearly = null;
      }
    });
  }

  // ── Memberships ──
  const tiers = $derived(
    maker.memberships
      .filter(({ hidden }) => !hidden)
      .map(({ id, name, monthly }) => ({ id, name, priceMonthly: monthly }))
  );
  const ticked = $derived(price.memberships.filter((id) => tiers.some((t) => t.id === id)));
  /** Not sold any more: those who pay for one would lose the portal with it. */
  const kept = $derived(
    maker.memberships.flatMap(({ id, hidden }) =>
      hidden && price.memberships.includes(id) ? [id] : []
    )
  );
  const gaps = $derived(itemGaps(ticked, tiers));
  /**
   * Still open with nothing ticked: the only one is taken out to put another
   * in, and the list may not go away in between.
   */
  let choosing = $state(false);
  /** One that was deleted opens nothing, and goes with this. */
  const include = (ids: string[]) =>
    change((p) => {
      p.memberships = [...ids, ...kept];
    });
  function switchMembers(on: boolean): void {
    choosing = on;
    if (!on) {
      was = { ...was, memberships: ticked };
      include([]);
      return;
    }
    const before = was.memberships?.length ? was.memberships : live?.memberships;
    const there = (before ?? []).filter((id) => tiers.some((t) => t.id === id));
    // The dearest alone gives the least away, and leaves no dearer one out.
    const dearest = tiersByPrice(tiers).at(-1);
    include(there.length ? there : dearest ? [dearest.id] : []);
  }

  const worth = $derived(
    worthKnowing(
      price,
      maker.memberships.filter(({ id }) => ticked.includes(id))
    )
  );
  const ten = $derived(
    price.monthly !== null && price.monthly > 0 && price.yearly === yearOf(price.monthly)
  );
  const onceComes = $derived(comesIn(price.once, maker.fee, maker.org.name));
  const monthlyComes = $derived(comesIn(price.monthly, maker.fee, maker.org.name));
</script>

{#snippet payers()}
  {#if stuck}
    <div class="price__note" role="status">
      <p>{stuck.text}</p>
      <button type="button" onclick={() => maker.desk.edit(stuck.mend)}>{stuck.act}</button>
    </div>
  {:else}
    {@const said = price.monthly === null && price.yearly === null ? planOff(plan.payers) : planStays(plan)}
    {#if said}<p class="price__say">{said}</p>{/if}
  {/if}
{/snippet}

<div class="price">
  <p class="price__intro">
    {m.portal_maker_price_intro()}
    {#if maker.needs.includes('way_in')}{m.portal_maker_price_nobody()}{/if}
  </p>

  {#each first as { key, text, act, mend } (key)}
    <div class="price__note">
      <p>{text}</p>
      {#if mend}
        <button type="button" onclick={() => maker.desk.edit(mend)}>{act}</button>
      {:else if act}
        <a href={payoutSetupHref(true)}>{act}</a>
      {/if}
    </div>
  {/each}

  <WayIn
    title={m.portal_maker_price_once()}
    sub={m.portal_maker_price_once_sub()}
    on={price.once !== null}
    onswitch={switchOnce}
  >
    <MoneyBox
      label={m.portal_maker_price_once_box()}
      value={price.once ?? 0}
      ask="50"
      per={m.portal_maker_price_once_per()}
      fault={wrong('once')}
      onwrite={(pence) =>
        change((p) => {
          p.once = pence;
        }, 'price.once')}
    />
    {#if onceComes}<p class="price__say">{onceComes}</p>{/if}
    {#if bought}
      <p class="price__say">
        {bought === 1
          ? m.portal_maker_price_bought_one()
          : m.portal_maker_price_bought({ count: bought })}
      </p>
    {/if}
    <OwnWords {maker} id="purchase" />
  </WayIn>

  <WayIn
    title={m.portal_maker_price_monthly()}
    sub={m.portal_maker_price_monthly_sub()}
    on={price.monthly !== null || price.yearly !== null}
    onswitch={switchMonthly}
  >
    <MoneyBox
      label={m.portal_maker_price_monthly_box()}
      value={price.monthly ?? 0}
      ask="12"
      per={m.portal_maker_price_monthly_per()}
      fault={wrong('monthly')}
      onwrite={(pence) => change((p) => setMonthly(p, pence), 'price.monthly')}
    />
    <div class="price__year">
      <span>{m.portal_maker_price_yearly_or()}</span>
      <MoneyBox
        small
        label={m.portal_maker_price_yearly_box()}
        value={price.yearly ?? 0}
        ask="120"
        per={m.portal_maker_price_yearly_per()}
        fault={wrong('yearly')}
        onwrite={(pence) =>
          change((p) => {
            p.yearly = pence;
          }, 'price.yearly')}
      />
    </div>
    {#if ten}<p class="price__say">{m.portal_maker_price_yearly_ten()}</p>{/if}
    {#if monthlyComes}<p class="price__say">{monthlyComes}</p>{/if}
    {@render payers()}
    <OwnWords {maker} id="subscription-monthly" title={m.portal_maker_pay_own_month()} />
    <OwnWords {maker} id="subscription-annual" title={m.portal_maker_pay_own_year()} />
  </WayIn>
  <!-- Turned off, those who pay are still there: it is said where it was turned off. -->
  {#if price.monthly === null && price.yearly === null}{@render payers()}{/if}

  <WayIn
    title={m.portal_maker_price_members()}
    sub={m.portal_maker_price_members_sub()}
    on={ticked.length > 0 || choosing}
    onswitch={tiers.length ? switchMembers : undefined}
  >
    {#if tiers.length}
      <PlanPicker
        {tiers}
        selected={ticked}
        label={m.portal_maker_price_members()}
        onToggle={(id) => {
          choosing = true;
          include(toggleTierId(ticked, id));
        }}
        onSelectFromTier={(id) => include(selectFromTier(ticked, id, tiers))}
      />
      {#if !ticked.length}<p class="price__say">{m.portal_maker_price_members_tick()}</p>{/if}
      {#each gaps as gap (gap.dearer.id)}
        <PlanGuidanceNote
          actions={[
            {
              label: m.portal_maker_price_gap_add({ name: gap.dearer.name }),
              onclick: () => include([...ticked, gap.dearer.id]),
            },
          ]}
        >
          <b>
            {m.portal_maker_price_gap({
              dearer: gap.dearer.name,
              cheaper: joinNames(gap.cheaper.map((t) => t.name)),
            })}
          </b>
          {m.portal_maker_price_gap_body({ dearer: gap.dearer.name })}
        </PlanGuidanceNote>
      {/each}
      {#each tiers.filter(({ id }) => ticked.includes(id)) as tier (tier.id)}
        <OwnWords
          {maker}
          id={tierPathId(tier.id)}
          title={m.portal_maker_pay_own_for({ name: tier.name })}
        />
      {/each}
    {:else}
      <p class="price__say">
        {m.portal_maker_price_members_none()}
        <a href="/studio/monetisation">{m.portal_maker_price_members_make()}</a>
      </p>
    {/if}
  </WayIn>
  {#if kept.length}
    <p class="price__say">
      {kept.length === 1
        ? m.portal_maker_price_members_kept_one()
        : m.portal_maker_price_members_kept({ count: kept.length })}
    </p>
  {/if}

  {#if worth}
    <p class="price__worth"><b>{m.portal_maker_price_worth()}</b> {worth}</p>
  {/if}

  <WherePeoplePay {maker} />
</div>

<style>
  .price {
    max-width: 44rem;
  }

  p {
    margin: 0;
    max-width: 62ch;
    color: var(--color-text-secondary);
  }

  .price__intro {
    min-height: var(--space-11);
    align-content: center;
  }

  /* Under a way in and not inside it: what is said while that is off. */
  .price > .price__say {
    margin-bottom: var(--space-5);
  }

  .price__say + .price__say {
    margin-top: calc(-1 * var(--space-2));
  }

  .price__year {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    color: var(--color-text);
    font-size: var(--text-lg);
  }

  .price__note,
  .price__worth {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
    margin-bottom: var(--space-5);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
  }

  .price__worth {
    display: block;
    color: var(--color-text);
  }

  .price__note p {
    flex: 1 1 18rem;
    color: var(--color-text);
  }

  a,
  button {
    display: inline-flex;
    align-items: center;
    min-height: var(--space-11);
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-weight: var(--font-medium);
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  a:focus-visible,
  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
