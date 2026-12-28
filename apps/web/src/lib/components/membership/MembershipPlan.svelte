<!--
  @component MembershipPlan

  Your plan (Codex-4mxee.10.7; home-you round U1, kit/you.js `planCard`,
  `manage`): the membership as H's deep panel (its plan, price, when it
  renews or ends, what it opens), and under it two calm rows that open in
  place:

  - Change plan: every plan the org sells on both billings, the member's own
    marked. Choose asks for the preview (its line waits in a skeleton);
    the confirm shows the preview's own figures; Pay sends them back
    unchanged (`PlanChange`). Into yearly starts today, charged less what is
    left of the month; out of yearly waits for the year's end. A cancelled
    membership keeps its plans locked: Keep your membership first.
  - Cancel your membership: what you keep and until when, then Cancel on
    <date>; Undo is Keep my membership.

  The foot carries Switch to yearly (the saving), the way to stay while a move
  waits, or Keep my membership while it ends; nothing while a payment is due or
  in dispute, and in dispute no change is offered at all. What each press does is `$lib/membership/held.svelte`, shared with
  the drawn look; the markup is here.
-->
<script lang="ts">
  import { AlertCircleIcon, ArrowLeftRightIcon, CheckIcon, LogOutIcon } from '$lib/components/ui/Icon';
  import { createHeld, refusalWords } from '$lib/membership/held.svelte';
  import {
    cancelTicks,
    changeRowLine,
    confirmWords,
    type MemberPlan,
    priceWords,
    statusLine,
    stayWords,
    type TierPrices,
  } from '$lib/membership/plan';
  import type { CurrentSubscription } from '$lib/types';
  import { formatSentenceDate } from '$lib/utils/format';
  import * as m from '$paraglide/messages';

  interface Props {
    plan: MemberPlan;
    tiers: readonly TierPrices[];
    orgId: string;
    orgName: string;
    /** Stripe's next try of a payment due, from the card read. */
    retryAt: string | null;
    /** What was bought here, for "What you bought stays yours". */
    boughtTitles: readonly string[];
    /** Arrived from For you's Switch to yearly: the yearly plan, chosen. */
    choose: 'year' | null;
    onplan: (next: CurrentSubscription) => void;
    /** Money moved today (into yearly): the page reads its receipts again. */
    onpaid: () => void;
    /** A write got no answer: the page reads the plan again. */
    reread: () => Promise<boolean>;
  }

  const { plan, tiers, orgId, orgName, retryAt, boughtTitles, choose, onplan, onpaid, reread }: Props = $props();

  const uid = $props.id();
  const held = createHeld({
    plan: () => plan,
    tiers: () => tiers,
    orgId: () => orgId,
    choose: () => choose,
    onplan: (next) => onplan(next),
    onpaid: () => onpaid(),
    reread: () => reread(),
  });
  const { change, toggle, switchToYearly, cancel, keep, stay } = held;
</script>

<section class="mem-part" aria-label={m.membership_your_plan()}>
  <div class="mem-plan" data-standing={plan.standing}>
    <p class="mem-plan__over">{m.membership_your_plan()}</p>
    <h2 class="mem-plan__name">{plan.tierName}</h2>
    <p class="mem-plan__price">{priceWords(plan.priceCents, plan.interval)}</p>
    <p class="mem-plan__text mem-plan__status" data-alert={plan.disputed || plan.standing === 'due' ? '' : undefined}>
      {#if plan.disputed || plan.standing === 'due'}<AlertCircleIcon />{/if}{statusLine(plan, retryAt)}
    </p>
    {#if !plan.disputed}<p class="mem-plan__text">{m.membership_opens()}</p>{/if}
    {#each held.foot ? [held.foot] : [] as f (f.action)}
      <div class="mem-plan__foot">
        <span>{f.text}</span>
        {#if f.action === 'year'}
          <button type="button" class="mem-btn" data-v="on-media" onclick={switchToYearly}>{m.membership_switch_yearly()}</button>
        {:else if f.action === 'stay'}
          <button type="button" class="mem-btn" data-v="on-media" disabled={held.busy === 'stay'} onclick={stay}>{stayWords(plan)}</button>
        {:else}
          <button type="button" class="mem-btn" data-v="on-media" disabled={held.busy === 'keep'} onclick={keep}>{m.membership_keep()}</button>
        {/if}
      </div>
    {/each}
  </div>

  <ul class="mem-rows" aria-label={m.membership_manage()}>
    {#if !plan.disputed}
    <li class="mem-row" data-row="change">
      <ArrowLeftRightIcon />
      <div>
        <b class="mem-row__head" id="{uid}-change">{m.membership_change_plan()}</b>
        <p>{changeRowLine(plan)}</p>
      </div>
      <button
        type="button"
        class="mem-more"
        aria-expanded={held.open === 'change'}
        aria-controls="{uid}-plans"
        onclick={() => toggle('change')}
      >
        {held.open === 'change' ? m.membership_close() : m.membership_see_plans()}
      </button>
    </li>
    {/if}
    {#if held.open === 'change'}
      <li class="mem-panel" id="{uid}-plans">
        <ul class="mem-opts">
          {#each held.options as option (option.id)}
            {@const chosen = change.chosen?.id === option.id}
            <li class="mem-opt" data-mine={option.mine ? '' : undefined} data-chosen={chosen ? '' : undefined}>
              <div><b>{option.name}</b><p>{option.cost}</p></div>
              {#if option.mine}
                <span class="mem-tag">{m.membership_your_tag()}</span>
              {:else if held.locked}
                <span class="mem-tag" data-quiet>{m.membership_keep_first()}</span>
              {:else}
                <button
                  type="button"
                  class="mem-btn"
                  data-v="quiet"
                  aria-pressed={chosen}
                  onclick={() => change.choose(option)}
                >
                  {m.membership_choose()}
                </button>
              {/if}
              {#if chosen}
                <div
                  class="mem-confirm"
                  role="group"
                  aria-label={m.membership_move_label({ plan: option.name })}
                  aria-busy={change.phase === 'previewing' || change.phase === 'paying'}
                >
                  {#if change.moved}<p class="mem-quiet">{m.membership_price_moved()}</p>{/if}
                  {#each change.preview ? [change.preview] : [] as preview (preview.prorationDate)}
                    {@const words = confirmWords(option, preview, plan)}
                    <p>{words.say}</p>
                    <p class="mem-acts">
                      <button type="button" class="mem-btn" data-v="primary" disabled={change.phase !== 'ready'} onclick={() => change.confirm()}>
                        {change.phase === 'paying'
                          ? preview.takesEffect === 'now'
                            ? m.membership_paying()
                            : m.membership_moving()
                          : words.button}
                      </button>
                      <button type="button" class="mem-btn" data-v="quiet" disabled={change.paying} onclick={() => change.notNow()}>{m.membership_not_now()}</button>
                    </p>
                  {:else}
                    {#if change.phase === 'previewing'}
                      <p class="mem-quiet" aria-hidden="true"><span class="mem-spin"></span></p>
                    {:else if change.previewFailed}
                      <p class="mem-err" role="alert"><AlertCircleIcon /><span>{m.membership_preview_failed()}</span></p>
                      <p class="mem-acts">
                        <button type="button" class="mem-btn" data-v="quiet" onclick={() => change.retry()}>{m.membership_try_again()}</button>
                      </p>
                    {/if}
                  {/each}
                  {#if change.refusal}
                    <p class="mem-err" role="alert"><AlertCircleIcon /><span>{refusalWords(change.refusal)}</span></p>
                  {/if}
                </div>
              {/if}
            </li>
          {/each}
        </ul>
        {#if tiers.length <= 1}
          <p class="mem-quiet">{m.membership_one_plan({ org: orgName })}</p>
        {/if}
      </li>
    {/if}
    {#each held.cancelLine ? [held.cancelLine] : [] as line (line)}
      <li class="mem-row" data-row="cancel">
        <LogOutIcon />
        <div>
          <b class="mem-row__head" id="{uid}-cancel">{m.membership_cancel_row()}</b>
          <p>{line}</p>
        </div>
        <button
          type="button"
          class="mem-more"
          aria-expanded={held.open === 'cancel'}
          aria-controls="{uid}-cancel-in"
          onclick={() => toggle('cancel')}
        >
          {held.open === 'cancel' ? m.membership_close() : m.membership_cancel()}
        </button>
      </li>
      {#if held.open === 'cancel'}
        {@const until = plan.periodEnd ? formatSentenceDate(plan.periodEnd) : ''}
        <li class="mem-panel" id="{uid}-cancel-in">
          <p class="mem-panel__lead">{m.membership_cancel_lead()}</p>
          <ul class="mem-ticks">
            {#each cancelTicks(plan, boughtTitles) as tick (tick)}
              <li><CheckIcon /><span>{tick}</span></li>
            {/each}
          </ul>
          <p class="mem-acts">
            <button type="button" class="mem-btn" data-v="quiet" disabled={held.busy === 'cancel'} onclick={cancel}>
              {held.busy === 'cancel' ? m.membership_cancelling() : m.membership_cancel_on({ date: until })}
            </button>
            <button type="button" class="mem-btn" data-v="primary" onclick={held.close}>{m.membership_keep()}</button>
          </p>
        </li>
      {/if}
    {/each}
  </ul>
</section>
