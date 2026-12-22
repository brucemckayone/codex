<!--
  @component MembershipPage

  Your membership, inside the org (Codex-4mxee.10.7; home-you rounds U1 and
  U2, kit/you.js `viewMembership`): your plan and changing or cancelling it,
  your portals' own plans, the card each pays with and changing it, and every
  receipt in one list, newest first, without leaving for the Revelations
  account pages. In H's order: the head (back to You, the title, one line,
  and one banner for every failed payment), then two columns from 1024 (the
  plan and the portal plans; Payment and Receipts), one on a phone.

  READS. The plan is the load's (awaited). The card, the receipts, what was
  bought here and the portal plans are read here once the page is drawn
  (`startMembershipReads`, each settled), into boxes already drawn; a failed
  one keeps its box, says so, and offers Try again (that read alone).

  WRITES answer with the plan's new row; the page takes it (`onplan`), and
  For you's welcome follows on its next load. Change card is Stripe's own
  page (`openBillingPortal`), which brings the person back here, read fresh.
-->
<script lang="ts">
  import type {
    PlanInvoice,
    PlanPaymentMethod,
  } from '@codex/shared-types';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import {
    AlertCircleIcon,
    CheckIcon,
    ChevronLeftIcon,
    CreditCardIcon,
  } from '$lib/components/ui/Icon';
  import { toast } from '$lib/components/ui/Toast';
  import type { ForYouRead } from '$lib/for-you/types';
  import { retryOf } from '$lib/membership/course-plans';
  import { bannerOf, type Failure } from '$lib/membership/payment-due';
  import { headLine, planOf } from '$lib/membership/plan';
  import { nextInvoices, settled, startMembershipReads } from '$lib/membership/reads';
  import {
    RECEIPTS_SHOWN,
    type Receipt,
    receiptDate,
    receiptsOf,
    stateWords,
  } from '$lib/membership/receipts';
  import { getPurchaseReceipt, listOrgPurchases, openBillingPortal } from '$lib/remote/account.remote';
  import {
    getMembershipCards,
    listMembershipInvoices,
    listOrgCoursePlans,
  } from '$lib/remote/subscription.remote';
  import type { MembershipPageData, PortalLook } from '$lib/server/membership-page';
  import type { CurrentSubscription, PurchaseListItem, UserCourseSubscription } from '$lib/types';
  import { formatPrice } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import MembershipPlan from './MembershipPlan.svelte';
  import PortalPlans from './PortalPlans.svelte';
  import './membership.css';

  interface Props {
    data: MembershipPageData & { choose: 'year' | null };
    orgId: string;
    orgName: string;
  }

  const { data, orgId, orgName }: Props = $props();

  const uid = $props.id();

  // ── The plan (awaited) ─────────────────────────────────────────────
  const planRead = data.plan;
  let current = $state<CurrentSubscription | null>(planRead.ok ? planRead.value.current : null);
  const tiers = planRead.ok ? planRead.value.tiers : [];
  const plan = $derived(planOf({ current, tiers }));
  const member = $derived(plan.kind === 'member' ? plan : null);

  // ── The reads made here (streamed into their boxes) ────────────────
  let cards = $state<ForYouRead<PlanPaymentMethod[]> | null>(null);
  let purchases = $state<ForYouRead<PurchaseListItem[]> | null>(null);
  let coursePlans = $state<ForYouRead<UserCourseSubscription[]> | null>(null);
  let looks = $state<readonly PortalLook[]>([]);
  let invoices = $state<PlanInvoice[]>([]);
  let cursor = $state<string | null>(null);
  let invoicesRead = $state<'wait' | 'ok' | 'failed'>('wait');
  let loadingMore = $state(false);
  let showAll = $state(false);

  function takeInvoices(read: ForYouRead<{ items: PlanInvoice[]; nextCursor: string | null }>) {
    if (!read.ok) {
      invoicesRead = 'failed';
      return;
    }
    invoices = read.value.items;
    cursor = read.value.nextCursor;
    invoicesRead = 'ok';
  }

  onMount(() => {
    const reads = startMembershipReads(orgId);
    void reads.cards.then((read) => (cards = read));
    void reads.purchases.then((read) => (purchases = read));
    void reads.plans.then((read) => (coursePlans = read));
    void reads.invoices.then(takeInvoices);
    void data.looks.then((read) => (looks = read.ok ? read.value : []));
  });

  // Try again: that read alone.
  async function retryCards() {
    cards = null;
    cards = await settled('cards', () => getMembershipCards(orgId));
  }
  async function retryReceipts() {
    invoicesRead = 'wait';
    const [inv, bought] = await Promise.all([
      settled('invoices', () =>
        listMembershipInvoices({ organizationId: orgId, limit: RECEIPTS_SHOWN })
      ),
      purchases?.ok ? Promise.resolve(purchases) : settled('purchases', () => listOrgPurchases(orgId)),
    ]);
    purchases = bought;
    takeInvoices(inv);
  }
  // Money moved (into yearly, paid today): that payment's receipt is new, so
  // the first page of receipts is read again. The list stays as it was until
  // the read lands, and stays if it fails (the move itself is done).
  async function paid() {
    const read = await settled('invoices', () =>
      listMembershipInvoices({ organizationId: orgId, limit: RECEIPTS_SHOWN })
    );
    if (!read.ok) return;
    showAll = false;
    takeInvoices(read);
  }
  async function retryPlans() {
    coursePlans = null;
    coursePlans = await settled('portal plans', () => listOrgCoursePlans(orgId));
  }

  // ── What was bought here ───────────────────────────────────────────
  const bought = $derived(purchases?.ok ? purchases.value : []);
  const boughtTitles = $derived(
    bought
      .filter((purchase) => purchase.status === 'completed')
      .map((purchase) => purchase.contentTitle ?? purchase.courseTitle ?? '')
      .filter((title) => title !== '')
  );
  const plansHeld = $derived(coursePlans?.ok ? coursePlans.value : []);

  // ── A failed payment, once for every plan ──────────────────────────
  const cardList = $derived(cards?.ok ? cards.value : null);
  const failures = $derived.by((): Failure[] => {
    const out: Failure[] = [];
    if (member?.standing === 'due' && current) {
      out.push({
        kind: 'membership',
        name: member.tierName,
        cents: member.priceCents,
        retryAt: retryOf(cardList, 'membership', current.id),
      });
    }
    for (const held of plansHeld) {
      if (held.status === 'past_due') {
        out.push({
          kind: 'course',
          name: held.course.title,
          cents: held.amountCents ?? 0,
          retryAt: retryOf(cardList, 'course', held.id),
        });
      }
    }
    return out;
  });
  const banner = $derived(bannerOf(failures));
  const membershipRetry = $derived(current ? retryOf(cardList, 'membership', current.id) : null);

  // ── Change card: Stripe's own page, then back here ─────────────────
  let cardOpening = $state(false);
  async function changeCard() {
    cardOpening = true;
    try {
      const { url } = await openBillingPortal({ returnUrl: page.url.href });
      window.location.assign(url);
    } catch {
      cardOpening = false;
      toast.error(m.membership_card_open_failed());
    }
  }

  // ── The cards, one row each (two plans can pay with two cards) ─────
  type CardRow = { key: string; card: NonNullable<PlanPaymentMethod['card']>; plans: string[]; failing: boolean };
  const cardRows = $derived.by((): CardRow[] => {
    const rows = new Map<string, CardRow>();
    for (const held of cardList ?? []) {
      if (!held.card) continue;
      const key = `${held.card.brand}:${held.card.last4}:${held.card.expMonth}:${held.card.expYear}`;
      const row = rows.get(key) ?? { key, card: held.card, plans: [], failing: false };
      row.plans.push(held.planName);
      if (held.status === 'past_due') row.failing = true;
      rows.set(key, row);
    }
    return [...rows.values()];
  });
  const brandName = (brand: string) => brand.charAt(0).toUpperCase() + brand.slice(1);
  const showPayment = $derived(member !== null || plansHeld.length > 0 || bought.length > 0);

  // ── Receipts: one list, newest first ───────────────────────────────
  const receipts = $derived(receiptsOf(invoices, cursor !== null, bought));
  const receiptsKnown = $derived(invoicesRead === 'ok' && purchases !== null);
  const receiptsShown = $derived(showAll ? receipts : receipts.slice(0, RECEIPTS_SHOWN));

  async function more() {
    if (cursor) {
      loadingMore = true;
      const read = await nextInvoices(orgId, cursor);
      loadingMore = false;
      if (!read.ok) {
        toast.error(m.membership_rc_failed());
        return;
      }
      invoices = [...invoices, ...read.value.items];
      cursor = read.value.nextCursor;
      showAll = true;
      return;
    }
    showAll = !showAll;
  }

  let receiptOpening = $state<string | null>(null);
  async function openPurchaseReceipt(receipt: Receipt) {
    if (receipt.source.type !== 'purchase') return;
    receiptOpening = receipt.key;
    try {
      const { receiptUrl } = await getPurchaseReceipt({ purchaseId: receipt.source.id, organizationId: orgId });
      window.location.assign(receiptUrl);
    } catch {
      receiptOpening = null;
      toast.error(m.membership_receipt_failed());
    }
  }

  const offer = $derived(plan.kind === 'none' ? plan.offer : null);
</script>

<div class="mem-page">
  <div class="mem" data-mem={member ? member.standing : 'none'}>
    <header class="mem-head">
      <p class="mem-back"><a href="/you"><ChevronLeftIcon />{m.membership_back()}</a></p>
      <div>
        <h1 class="mem-title">{member ? m.membership_page_title() : m.membership_title_none()}</h1>
        {#if planRead.ok}
          <p class="mem-line">{headLine(plan, bought.length > 0)}</p>
        {/if}
      </div>
      {#each banner ? [banner] : [] as said (said)}
        <p class="mem-banner" role="status">
          <AlertCircleIcon /><span>{said}</span>
          <button type="button" class="mem-btn" data-v="primary" disabled={cardOpening} onclick={changeCard}>
            {cardOpening ? m.membership_card_opening() : m.membership_change_card()}
          </button>
        </p>
      {/each}
    </header>

    <div class="mem-cols">
      <div class="mem-col">
        {#if !planRead.ok}
          <p class="mem-failed" role="status">{m.membership_plan_failed()}
            <a class="mem-more" href={page.url.pathname}>{m.membership_try_again()}</a></p>
        {:else}
          {#each member ? [member] : [] as held (held.tierId)}
            <MembershipPlan
              plan={held}
              {tiers}
              {orgId}
              {orgName}
              retryAt={membershipRetry}
              {boughtTitles}
              choose={data.choose}
              onplan={(next) => (current = next)}
              onpaid={paid}
            />
          {:else}
            <section class="mem-part" aria-labelledby="{uid}-offer">
              <div class="mem-plan">
                {#if offer}
                  <p class="mem-plan__over">{m.membership_offer_from({ price: formatPrice(offer.monthlyCents) })}</p>
                  <h2 class="mem-plan__name" data-offer id="{uid}-offer">{m.membership_offer_title()}</h2>
                  <ul class="mem-ticks">
                    <li><CheckIcon /><span>{m.membership_offer_all()}</span></li>
                    <li><CheckIcon /><span>{m.membership_offer_portals()}</span></li>
                    <li><CheckIcon /><span>{m.membership_offer_next()}</span></li>
                    {#if offer.saving}
                      <li><CheckIcon /><span>{m.membership_offer_save({ percent: String(offer.saving.percent), year: formatPrice(offer.saving.yearCents) })}</span></li>
                    {/if}
                  </ul>
                  {#if bought.length > 0}<p class="mem-plan__text">{m.membership_offer_kept()}</p>{/if}
                  <div class="mem-plan__foot">
                    <span>
                      {offer.saving
                        ? m.membership_offer_prices({ month: formatPrice(offer.monthlyCents), year: formatPrice(offer.saving.yearCents) })
                        : m.membership_offer_prices_month({ month: formatPrice(offer.monthlyCents) })}
                    </span>
                    <a class="mem-btn" data-v="on-media" href="/pricing">{m.membership_become()}</a>
                  </div>
                {:else}
                  <h2 class="mem-plan__name" data-offer id="{uid}-offer">{m.membership_title_none()}</h2>
                  <p class="mem-plan__text">{m.membership_offer_none({ org: orgName })}</p>
                {/if}
              </div>
            </section>
          {/each}
        {/if}

        {#if coursePlans && !coursePlans.ok}
          <p class="mem-failed" role="status">{m.membership_pp_failed()}
            <button type="button" class="mem-more" onclick={retryPlans}>{m.membership_try_again()}</button></p>
        {:else if plansHeld.length > 0}
          <PortalPlans
            plans={plansHeld}
            {looks}
            cards={cardList}
            member={member !== null}
            {orgId}
            onchangecard={changeCard}
            onpaid={paid}
            {cardOpening}
          />
        {/if}
      </div>

      <div class="mem-col">
        {#if showPayment}
          <section class="mem-part" aria-labelledby="{uid}-pay">
            <h2 class="mem-h" id="{uid}-pay">{m.membership_payment()}</h2>
            {#if member === null && plansHeld.length === 0}
              <ul class="mem-rows">
                <li class="mem-row"><CreditCardIcon /><div><b class="mem-row__head">{m.membership_card_none()}</b><p>{m.membership_card_none_line()}</p></div><span></span></li>
              </ul>
            {:else if cards === null}
              <ul class="mem-rows" aria-busy="true">
                <li class="mem-row" data-wait><CreditCardIcon /><div><span class="mem-spin" aria-hidden="true"></span></div><span></span></li>
              </ul>
            {:else if !cards.ok || cardRows.length === 0}
              <ul class="mem-rows">
                <li class="mem-row" data-row="card-failed">
                  <CreditCardIcon />
                  <div><b class="mem-row__head">{m.membership_card_failed()}</b>
                    {#if !cards.ok}<p><button type="button" class="mem-more" onclick={retryCards}>{m.membership_try_again()}</button></p>{/if}</div>
                  <button type="button" class="mem-more" disabled={cardOpening} onclick={changeCard}>{cardOpening ? m.membership_card_opening() : m.membership_card_change()}</button>
                </li>
              </ul>
            {:else}
              <ul class="mem-rows">
                {#each cardRows as row (row.key)}
                  <li class="mem-row" data-row="card" data-alert={row.failing ? '' : undefined}>
                    <CreditCardIcon />
                    <div>
                      <b class="mem-row__head">{m.membership_card({ brand: brandName(row.card.brand), last4: row.card.last4 })}</b>
                      <p>
                        {row.failing
                          ? m.membership_card_declined()
                          : m.membership_card_expires({ month: String(row.card.expMonth).padStart(2, '0'), year: String(row.card.expYear) })}
                        {#if cardRows.length > 1}{' '}{m.membership_card_pays({ plans: row.plans.join(', ') })}{/if}
                      </p>
                    </div>
                    <button type="button" class="mem-more" disabled={cardOpening} onclick={changeCard}>
                      {cardOpening ? m.membership_card_opening() : m.membership_card_change()}
                    </button>
                  </li>
                {/each}
              </ul>
              <p class="mem-quiet">{m.membership_card_note()}</p>
            {/if}
          </section>
        {/if}

        <section class="mem-part mem-part--rc" aria-labelledby="{uid}-rc">
          <h2 class="mem-h" id="{uid}-rc">
            {m.membership_receipts()}{#if receiptsKnown && cursor === null && receipts.length > 0}{' '}<span class="mem-count">{receipts.length}</span>{/if}
          </h2>
          {#if invoicesRead === 'failed' || (purchases && !purchases.ok)}
            <p class="mem-failed" role="status">{m.membership_rc_failed()}
              <button type="button" class="mem-more" onclick={retryReceipts}>{m.membership_try_again()}</button></p>
          {:else if !receiptsKnown}
            <ol class="mem-rcs" aria-busy="true">
              {#each [0, 1, 2] as row (row)}
                <li class="mem-rc" data-wait><span class="mem-spin" aria-hidden="true"></span></li>
              {/each}
            </ol>
          {:else if receipts.length === 0}
            <p class="mem-empty">{m.membership_rc_empty({ org: orgName })}</p>
          {:else}
            <ol class="mem-rcs">
              {#each receiptsShown as receipt (receipt.key)}
                {@const when = receiptDate(receipt.at)}
                <li class="mem-rc" data-state={receipt.state}>
                  <span class="mem-rc__when">{when}</span>
                  <span class="mem-rc__what"><b>{receipt.what}</b><span>{receipt.kind}<span class="mem-rc__date">, {when}</span></span></span>
                  <span class="mem-rc__cost">{formatPrice(receipt.cents)}</span>
                  <span class="mem-rc__end">
                    <span class="mem-rc__state">{stateWords(receipt.state)}</span>
                    {#if receipt.state !== 'open'}
                      {#if receipt.source.type === 'invoice'}
                        {#if receipt.source.url}
                          <a class="mem-more" href={receipt.source.url} aria-label={m.membership_receipt_label({ what: receipt.what, date: when })}>{m.membership_receipt()}</a>
                        {/if}
                      {:else}
                        <button
                          type="button"
                          class="mem-more"
                          disabled={receiptOpening === receipt.key}
                          aria-label={m.membership_receipt_label({ what: receipt.what, date: when })}
                          onclick={() => openPurchaseReceipt(receipt)}
                        >
                          {receiptOpening === receipt.key ? m.membership_card_opening() : m.membership_receipt()}
                        </button>
                      {/if}
                    {/if}
                  </span>
                </li>
              {/each}
            </ol>
            {#if cursor !== null || receipts.length > RECEIPTS_SHOWN}
              <p class="mem-back">
                <button type="button" class="mem-more" aria-expanded={showAll} disabled={loadingMore} onclick={more}>
                  {cursor !== null
                    ? showAll
                      ? m.membership_rc_more()
                      : m.membership_rc_all()
                    : showAll
                      ? m.membership_rc_fewer()
                      : `${m.membership_rc_all()} ${receipts.length}`}
                </button>
              </p>
            {/if}
          {/if}
        </section>
      </div>
    </div>
  </div>
</div>
