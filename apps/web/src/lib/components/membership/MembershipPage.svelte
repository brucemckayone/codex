<!--
  @component MembershipPage

  Your membership, inside the org (Codex-4mxee.10.7; home-you rounds U1 and
  U2, kit/you.js `viewMembership`): your plan and changing or cancelling it,
  your portals' own plans, the card each pays with and changing it, and every
  receipt in one list, newest first, without leaving for the Revelations
  account pages. In H's order: the head (back to You, the title, one line,
  and one banner for every failed payment), then two columns from 1024 (the
  plan and the portal plans; Payment and Receipts), one on a phone.

  What it reads, asks again and hands on is `$lib/membership/opened.svelte`,
  shared with the drawn look: the plan is the load's (awaited), the rest is
  read once the page is drawn, into boxes already drawn; a failed one keeps
  its box, says so, and offers Try again (that read alone). WRITES answer with
  the plan's new row; the page takes it (`onplan`), and For you's welcome
  follows on its next load.
-->
<script lang="ts">
  import { page } from '$app/state';
  import {
    AlertCircleIcon,
    CheckIcon,
    ChevronLeftIcon,
    CreditCardIcon,
  } from '$lib/components/ui/Icon';
  import { brandName, openMembership } from '$lib/membership/opened.svelte';
  import { headLine } from '$lib/membership/plan';
  import { RECEIPTS_SHOWN, receiptDate, stateWords } from '$lib/membership/receipts';
  import type { MembershipPageData } from '$lib/server/membership-page';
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

  const opened = openMembership({ data: () => data, orgId: () => orgId });
  const { tiers, changeCard } = opened;
  const plan = $derived(opened.plan);
  const member = $derived(opened.member);
  const bought = $derived(opened.bought);
  const receipts = $derived(opened.receipts);

  const offer = $derived(plan.kind === 'none' ? plan.offer : null);
</script>

<div class="mem-page">
  <div class="mem" data-mem={member ? member.standing : 'none'}>
    <header class="mem-head">
      <p class="mem-back"><a href="/you"><ChevronLeftIcon />{m.membership_back()}</a></p>
      <div>
        <h1 class="mem-title">{member ? m.membership_page_title() : m.membership_title_none()}</h1>
        {#if opened.planRead}
          <p class="mem-line">{headLine(plan, bought.length > 0)}</p>
        {/if}
      </div>
      {#each opened.banner ? [opened.banner] : [] as said (said)}
        <p class="mem-banner" role="status">
          <AlertCircleIcon /><span>{said}</span>
          <button type="button" class="mem-btn" data-v="primary" disabled={opened.cardOpening} onclick={changeCard}>
            {opened.cardOpening ? m.membership_card_opening() : m.membership_change_card()}
          </button>
        </p>
      {/each}
    </header>

    <div class="mem-cols">
      <div class="mem-col">
        {#if !opened.planRead}
          <p class="mem-failed" role="status">{m.membership_plan_failed()}
            <a class="mem-more" href={page.url.pathname}>{m.membership_try_again()}</a></p>
        {:else}
          {#each member ? [member] : [] as held (held.tierId)}
            <MembershipPlan
              plan={held}
              {tiers}
              {orgId}
              {orgName}
              retryAt={opened.membershipRetry}
              boughtTitles={opened.boughtTitles}
              choose={data.choose}
              onplan={opened.take}
              onpaid={opened.paid}
              reread={opened.reread}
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

        {#if opened.coursePlans && !opened.coursePlans.ok}
          <p class="mem-failed" role="status">{m.membership_pp_failed()}
            <button type="button" class="mem-more" onclick={opened.retryPlans}>{m.membership_try_again()}</button></p>
        {:else if opened.plansHeld.length > 0}
          <PortalPlans
            plans={opened.plansHeld}
            looks={opened.looks}
            cards={opened.cardList}
            member={member !== null}
            {orgId}
            onchangecard={changeCard}
            onpaid={opened.paid}
            reread={opened.rereadPlans}
            cardOpening={opened.cardOpening}
          />
        {/if}
      </div>

      <div class="mem-col">
        {#if opened.showPayment}
          <section class="mem-part" aria-labelledby="{uid}-pay">
            <h2 class="mem-h" id="{uid}-pay">{m.membership_payment()}</h2>
            {#if member === null && opened.plansHeld.length === 0}
              <ul class="mem-rows">
                <li class="mem-row"><CreditCardIcon /><div><b class="mem-row__head">{m.membership_card_none()}</b><p>{m.membership_card_none_line()}</p></div><span></span></li>
              </ul>
            {:else if opened.cards === null}
              <ul class="mem-rows" aria-busy="true">
                <li class="mem-row" data-wait><CreditCardIcon /><div><span class="mem-spin" aria-hidden="true"></span></div><span></span></li>
              </ul>
            {:else if !opened.cards.ok || opened.cardRows.length === 0}
              <ul class="mem-rows">
                <li class="mem-row" data-row="card-failed">
                  <CreditCardIcon />
                  <div><b class="mem-row__head">{m.membership_card_failed()}</b>
                    {#if !opened.cards.ok}<p><button type="button" class="mem-more" onclick={opened.retryCards}>{m.membership_try_again()}</button></p>{/if}</div>
                  <button type="button" class="mem-more" disabled={opened.cardOpening} onclick={changeCard}>{opened.cardOpening ? m.membership_card_opening() : m.membership_card_change()}</button>
                </li>
              </ul>
            {:else}
              <ul class="mem-rows">
                {#each opened.cardRows as row (row.key)}
                  <li class="mem-row" data-row="card" data-alert={row.failing ? '' : undefined}>
                    <CreditCardIcon />
                    <div>
                      <b class="mem-row__head">{m.membership_card({ brand: brandName(row.card.brand), last4: row.card.last4 })}</b>
                      <p>
                        {row.failing
                          ? m.membership_card_declined()
                          : m.membership_card_expires({ month: String(row.card.expMonth).padStart(2, '0'), year: String(row.card.expYear) })}
                        {#if opened.cardRows.length > 1}{' '}{m.membership_card_pays({ plans: row.plans.join(', ') })}{/if}
                      </p>
                    </div>
                    <button type="button" class="mem-more" disabled={opened.cardOpening} onclick={changeCard}>
                      {opened.cardOpening ? m.membership_card_opening() : m.membership_card_change()}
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
            {m.membership_receipts()}{#if opened.receiptsKnown && !opened.moreReceipts && receipts.length > 0}{' '}<span class="mem-count">{receipts.length}</span>{/if}
          </h2>
          {#if opened.receiptsFailed}
            <p class="mem-failed" role="status">{m.membership_rc_failed()}
              <button type="button" class="mem-more" onclick={opened.retryReceipts}>{m.membership_try_again()}</button></p>
          {:else if !opened.receiptsKnown}
            <ol class="mem-rcs" aria-busy="true">
              {#each [0, 1, 2] as row (row)}
                <li class="mem-rc" data-wait><span class="mem-spin" aria-hidden="true"></span></li>
              {/each}
            </ol>
          {:else if receipts.length === 0}
            <p class="mem-empty">{m.membership_rc_empty({ org: orgName })}</p>
          {:else}
            <ol class="mem-rcs">
              {#each opened.receiptsShown as receipt (receipt.key)}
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
                          disabled={opened.receiptOpening === receipt.key}
                          aria-label={m.membership_receipt_label({ what: receipt.what, date: when })}
                          onclick={() => opened.openPurchaseReceipt(receipt)}
                        >
                          {opened.receiptOpening === receipt.key ? m.membership_card_opening() : m.membership_receipt()}
                        </button>
                      {/if}
                    {/if}
                  </span>
                </li>
              {/each}
            </ol>
            {#if opened.moreReceipts || receipts.length > RECEIPTS_SHOWN}
              <p class="mem-back">
                <button type="button" class="mem-more" aria-expanded={opened.showAll} disabled={opened.loadingMore} onclick={opened.more}>
                  {opened.moreReceipts
                    ? opened.showAll
                      ? m.membership_rc_more()
                      : m.membership_rc_all()
                    : opened.showAll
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
