<!--
  @component Membership, for somebody who has one: where it stands, what it
  opens, and a few quiet lines: how it is paid, their card, their receipts and
  stopping. A line that asks for something first opens where it is.

  Every write and every word about money is `$lib/membership`'s, the same as
  today's page (`held.svelte`, `plan`).
-->
<script lang="ts">
  import { onMount, type Snippet, tick } from 'svelte';
  import { createHeld, refusalWords } from '$lib/membership/held.svelte';
  import type { OpenedMembership } from '$lib/membership/opened.svelte';
  import {
    cancelGo,
    cancelTicks,
    changeRowLine,
    confirmWords,
    type MemberPlan,
    type PlanOption,
    priceWords,
    statusLine,
    stayWords,
  } from '$lib/membership/plan';
  import type { PlaceSets } from '$lib/org-copy/place-sets';
  import { formatPriceSaid, formatSentenceDate } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import Confirm from './Confirm.svelte';
  import { focusOn } from './focus';
  import Opens from './Opens.svelte';
  import { otherWay, nothingToChange } from './pay-line';
  import Quiet from './Quiet.svelte';
  import Ticks from './Ticks.svelte';

  interface Props {
    plan: MemberPlan;
    opened: OpenedMembership;
    sets: PlaceSets;
    org: { id: string; slug: string; name: string };
    /** Arrived from For you's year: it is asked about at once. */
    choose: 'year' | null;
    /** The page's parts, for the bar and for whoever is sent to one. */
    ids: { top: string; opens: string; pay: string; stop: string };
    /** Their portals' own plans, and their card and receipts: the same for everybody. */
    portals: Snippet;
    lines: Snippet;
  }

  const { plan, opened, sets, org, choose, ids, portals, lines }: Props = $props();
  const uid = $props.id();
  const topId = `${uid}-top`;
  const askPay = `${uid}-ask-pay`;
  const askStop = `${uid}-ask-stop`;
  const keepId = `${uid}-keep`;

  const held = createHeld({
    plan: () => plan,
    tiers: () => opened.tiers,
    orgId: () => org.id,
    // While a payment is due the card is put right first, and only then the year (`footOf`).
    choose: () => (plan.standing === 'due' ? null : choose),
    onplan: (next) => opened.take(next),
    onpaid: () => void opened.paid(),
    reread: () => opened.reread(),
    say: formatPriceSaid,
  });
  const { change } = held;

  // Sent here to pay by the year: that line is brought into view.
  onMount(() => {
    void tick().then(() => {
      if (held.open === 'change') void focusOn(ids.pay, { into: true });
    });
  });

  const price = $derived(m.drawn_mb_pays({ price: priceWords(plan.priceCents, plan.interval, formatPriceSaid) }));
  const until = $derived(plan.periodEnd ? formatSentenceDate(plan.periodEnd) : '');
  /** Under the title. A payment that is due is said below it, once for every plan. */
  const where = $derived(
    plan.disputed || plan.standing === 'ends' || (plan.standing === 'renews' && (plan.toMonthly || plan.toPlan))
      ? statusLine(plan, opened.membershipRetry, formatPriceSaid)
      : plan.standing === 'renews' && until
        ? `${price} ${m.drawn_place_renews({ date: until })}`
        : price
  );

  // ── How it is paid ──
  /** One plan here, and theirs: the only change there is, is the other way to pay. */
  const other = $derived(otherWay(held.options));
  const payTitle = $derived(
    !other || plan.toPlan ? m.membership_change_plan() : other.interval === 'year' ? m.drawn_mb_year() : m.drawn_mb_month()
  );
  const payLine = $derived.by(() => {
    if (!other) return changeRowLine(plan);
    const month = formatPriceSaid(plan.monthlyCents);
    if (other.interval === 'month') {
      return until ? m.drawn_mb_month_say({ month, date: until }) : m.drawn_mb_month_say_plain({ month });
    }
    const year = formatPriceSaid(plan.yearlyCents);
    const { saving } = plan;
    return saving
      ? m.drawn_mb_year_say({
          year,
          percent: String(saving.percent),
          less: formatPriceSaid(saving.twelveMonthsCents - saving.yearCents),
          month,
        })
      : m.drawn_mb_year_say_plain({ year });
  });

  function askToPay() {
    const open = held.open === 'change';
    held.toggle('change');
    if (!open && other) void change.choose(other);
    void focusOn(open ? askPay : ids.pay);
  }
  async function move() {
    await change.confirm();
    // Made, and what was pressed is gone.
    if (held.open !== 'change') await focusOn(ids.pay);
  }
  function leaveMove() {
    if (other) {
      askToPay();
      return;
    }
    change.notNow();
    void focusOn(ids.pay);
  }
  async function stay() {
    await held.stay();
    await focusOn(ids.pay);
  }

  // ── Stopping, and thinking again ──
  function askToStop() {
    const open = held.open === 'cancel';
    held.toggle('cancel');
    void focusOn(open ? askStop : ids.stop);
  }
  async function stop() {
    if (held.busy) return;
    await held.cancel();
    if (held.open === 'cancel') return;
    // Where it stands now is said at the top, with the way back; once it has
    // ended, the page itself is another.
    await focusOn(opened.member ? keepId : ids.top);
    scrollTo({ top: 0, behavior: 'instant' });
  }
  async function keep() {
    if (held.busy) return;
    await held.keep();
    if (plan.standing !== 'ends') await focusOn(topId);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || held.busy || change.phase === 'paying') return;
    if (held.open === 'change') askToPay();
    else if (held.open === 'cancel') askToStop();
  }
</script>

{#snippet confirm(option: PlanOption)}
  <Confirm
    {change}
    label={m.membership_move_label({ plan: option.name })}
    words={(preview) => confirmWords(option, preview, plan, formatPriceSaid)}
    refused={refusalWords}
    onyes={move}
    onno={leaveMove}
  />
{/snippet}

<header class="dr-top">
  <h1 id={topId} tabindex="-1">{m.membership_page_title()}</h1>
  <p class="mb__say"><b>{plan.tierName}.</b> {where}</p>
  {#each opened.banner ? [opened.banner] : [] as said (said)}
    <div class="mb__due" role="status">
      <p>{said}</p>
      <button type="button" class="dr-btn" disabled={opened.cardOpening} onclick={opened.changeCard}>
        {opened.cardOpening ? m.membership_card_opening() : m.membership_change_card()}
      </button>
    </div>
  {/each}
  {#if held.foot?.action === 'keep'}
    <p class="mb__s">{held.foot?.text}</p>
    <button type="button" class="dr-btn mb__keep" id={keepId} aria-disabled={held.busy === 'keep'} onclick={keep}>
      {held.busy === 'keep' ? m.membership_working() : m.membership_keep()}
    </button>
  {/if}
</header>

<Opens id={ids.opens} {sets} {org} tier={{ id: plan.tierId, name: plan.tierName }} closed={plan.disputed} />

{@render portals()}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="mb__lines" {onkeydown}>
  {#if !nothingToChange(plan, held.options)}
    <Quiet id={ids.pay} title={payTitle}>
      {#if held.foot?.action === 'stay'}
        <!-- Already moving, to the month or to another plan: it is said, with the way to stay. -->
        <p>{statusLine(plan, null, formatPriceSaid)} {held.foot?.text}</p>
        <div class="mb__act">
          <button type="button" class="mb__q ink-under" disabled={held.busy === 'stay'} onclick={stay}>{stayWords(plan)}</button>
        </div>
      {:else}
        <p>{payLine}</p>
      {/if}
      {#if other}
        {#if held.locked}
          <p class="mb__note">{m.drawn_mb_locked()}</p>
        {:else if held.open === 'change'}
          {@render confirm(other)}
        {:else if held.foot?.action !== 'stay'}
          <div class="mb__act">
            <button type="button" class="mb__q ink-under" id={askPay} aria-expanded="false" onclick={askToPay}>
              {other.interval === 'year' ? m.drawn_mb_year_go() : m.drawn_mb_month_go()}
            </button>
          </div>
        {/if}
      {:else}
        <div class="mb__act">
          <button type="button" class="mb__q ink-under" id={askPay} aria-expanded={held.open === 'change'} aria-controls="{uid}-plans" onclick={askToPay}>
            {held.open === 'change' ? m.membership_close() : m.membership_see_plans()}
          </button>
          {#if held.foot?.action === 'year' && held.open !== 'change'}
            <button type="button" class="mb__q ink-under" onclick={() => held.switchToYearly()}>{m.membership_switch_yearly()}</button>
          {/if}
        </div>
        {#if held.open === 'change'}
          <ul class="mb__opts" id="{uid}-plans">
            {#each held.options as option (option.id)}
              {@const chosen = change.chosen?.id === option.id}
              <li>
                <div class="mb__opt">
                  <span><b>{option.name}</b><span class="mb__soft">{option.cost}</span></span>
                  {#if option.mine}
                    <span class="mb__soft">{m.membership_your_tag()}</span>
                  {:else if held.locked}
                    <span class="mb__soft">{m.membership_keep_first()}</span>
                  {:else}
                    <button type="button" class="mb__q ink-under" aria-pressed={chosen} onclick={() => change.choose(option)}>
                      {m.membership_choose()}<span class="hid">, {option.name}</span>
                    </button>
                  {/if}
                </div>
                {#if chosen}{@render confirm(option)}{/if}
              </li>
            {/each}
          </ul>
        {/if}
      {/if}
    </Quiet>
  {/if}

  {@render lines()}

  {#each held.cancelLine ? [held.cancelLine] : [] as line (line)}
    <Quiet id={ids.stop} title={m.drawn_mb_stop()}>
      <p>{m.drawn_mb_stop_say({ line })}</p>
      {#if held.open === 'cancel'}
        <div class="mb__sure">
          <p>{m.membership_cancel_lead()}</p>
          <Ticks ticks={cancelTicks(plan, opened.boughtTitles)} />
          <div class="mb__act">
            <button type="button" class="dr-btn" aria-disabled={held.busy === 'cancel'} onclick={stop}>
              {held.busy === 'cancel' ? m.membership_cancelling() : cancelGo(plan)}
            </button>
            <button type="button" class="mb__q ink-under" onclick={askToStop}>{m.membership_keep()}</button>
          </div>
        </div>
      {:else}
        <div class="mb__act">
          <button type="button" class="mb__q ink-under" id={askStop} aria-expanded="false" onclick={askToStop}>{m.drawn_mb_stop_go()}</button>
        </div>
      {/if}
    </Quiet>
  {/each}
</div>
