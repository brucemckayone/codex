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

  The foot carries Switch to yearly (the saving), Stay yearly while a move to
  monthly waits, or Keep my membership while it ends; nothing while a payment
  is due. Every write answers with the membership's new row, handed to the
  page (`onplan`); nothing is read again.
-->
<script lang="ts">
  import { AlertCircleIcon, ArrowLeftRightIcon, CheckIcon, LogOutIcon } from '$lib/components/ui/Icon';
  import { toast } from '$lib/components/ui/Toast';
  import { membershipChangeInput } from '$lib/membership/course-plans';
  import { type MoveRefusal, PlanChange } from '$lib/membership/plan-change.svelte';
  import {
    cancelRowLine,
    cancelTicks,
    changeRowLine,
    confirmWords,
    footOf,
    type MemberPlan,
    movedToast,
    optionsOf,
    type PlanOption,
    priceWords,
    statusLine,
    type TierPrices,
  } from '$lib/membership/plan';
  import {
    cancelSubscription,
    changeSubscriptionTier,
    keepCurrentPlan,
    previewSubscriptionTierChange,
    reactivateSubscription,
  } from '$lib/remote/subscription.remote';
  import type { CurrentSubscription, TierChangePreview } from '$lib/types';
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
  }

  const { plan, tiers, orgId, orgName, retryAt, boughtTitles, choose, onplan, onpaid }: Props = $props();

  const uid = $props.id();
  const options = $derived(optionsOf(plan, tiers));
  const foot = $derived(footOf(plan));
  const cancelLine = $derived(cancelRowLine(plan));
  const locked = $derived(plan.standing === 'ends');

  let open = $state<'' | 'change' | 'cancel'>('');
  let busy = $state<'' | 'cancel' | 'keep' | 'stay'>('');

  const change = new PlanChange<PlanOption, TierChangePreview, CurrentSubscription>({
    preview: (option) =>
      previewSubscriptionTierChange({
        organizationId: orgId,
        newTierId: option.tierId,
        billingInterval: option.interval,
      }),
    commit: (option, preview) =>
      changeSubscriptionTier(membershipChangeInput(orgId, option, preview)),
    done: (next, option, preview) => {
      const before = plan;
      onplan(next);
      open = '';
      const said = movedToast(option, preview, before);
      if (preview.takesEffect === 'now') {
        // Money moved now: no Undo; the receipt is the record.
        toast.success(said);
        onpaid();
        return;
      }
      toast.add({
        title: said,
        variant: 'neutral',
        action: { label: m.you_undo(), onPress: () => void stay() },
      });
    },
  });

  // For you's Switch to yearly: the plans open, the yearly one chosen.
  let arrived = false;
  $effect(() => {
    if (arrived || choose !== 'year' || plan.interval !== 'month' || locked) return;
    arrived = true;
    const yearly = options.find((o) => o.tierId === plan.tierId && o.interval === 'year');
    if (!yearly) return;
    open = 'change';
    void change.choose(yearly);
  });

  function refusalWords(why: MoveRefusal | null): string {
    if (why === 'declined') return m.membership_declined();
    if (why === 'cancelling') return m.membership_keep_first();
    return m.membership_refused();
  }

  function toggle(what: 'change' | 'cancel') {
    change.notNow();
    open = open === what ? '' : what;
  }

  function switchToYearly() {
    const yearly = options.find((o) => o.tierId === plan.tierId && o.interval === 'year');
    if (!yearly) return;
    open = 'change';
    if (change.chosen?.id !== yearly.id) void change.choose(yearly);
  }

  type Answer = { success: true; data: CurrentSubscription } | { success: false };
  async function write(what: 'cancel' | 'keep' | 'stay', send: () => Promise<Answer>): Promise<CurrentSubscription | null> {
    busy = what;
    const answer = await send().catch((): Answer => ({ success: false }));
    busy = '';
    if (!answer.success) {
      toast.error(m.membership_refused());
      return null;
    }
    onplan(answer.data);
    return answer.data;
  }

  async function cancel() {
    const until = plan.periodEnd ? formatSentenceDate(plan.periodEnd) : '';
    const next = await write('cancel', () => cancelSubscription({ organizationId: orgId }));
    if (!next) return;
    open = '';
    toast.add({
      title: m.membership_cancelled({ date: until }),
      variant: 'neutral',
      action: { label: m.you_undo(), onPress: () => void keep() },
    });
  }

  async function keep() {
    const next = await write('keep', () => reactivateSubscription({ organizationId: orgId }));
    if (next?.currentPeriodEnd) {
      toast.success(m.membership_kept({ date: formatSentenceDate(next.currentPeriodEnd) }));
    }
  }

  async function stay() {
    const next = await write('stay', () => keepCurrentPlan({ organizationId: orgId }));
    if (next) toast.success(m.membership_kept_plan({ plan: next.tier?.name ?? plan.tierName }));
  }
</script>

<section class="mem-part" aria-label={m.membership_your_plan()}>
  <div class="mem-plan" data-standing={plan.standing}>
    <p class="mem-plan__over">{m.membership_your_plan()}</p>
    <h2 class="mem-plan__name">{plan.tierName}</h2>
    <p class="mem-plan__price">{priceWords(plan.priceCents, plan.interval)}</p>
    <p class="mem-plan__text mem-plan__status" data-alert={plan.standing === 'due' ? '' : undefined}>
      {#if plan.standing === 'due'}<AlertCircleIcon />{/if}{statusLine(plan, retryAt)}
    </p>
    <p class="mem-plan__text">{m.membership_opens()}</p>
    {#each foot ? [foot] : [] as f (f.action)}
      <div class="mem-plan__foot">
        <span>{f.text}</span>
        {#if f.action === 'year'}
          <button type="button" class="mem-btn" data-v="on-media" onclick={switchToYearly}>{m.membership_switch_yearly()}</button>
        {:else if f.action === 'stay'}
          <button type="button" class="mem-btn" data-v="on-media" disabled={busy === 'stay'} onclick={stay}>{m.membership_stay_yearly()}</button>
        {:else}
          <button type="button" class="mem-btn" data-v="on-media" disabled={busy === 'keep'} onclick={keep}>{m.membership_keep()}</button>
        {/if}
      </div>
    {/each}
  </div>

  <ul class="mem-rows" aria-label={m.membership_manage()}>
    <li class="mem-row" data-row="change">
      <ArrowLeftRightIcon />
      <div>
        <b class="mem-row__head" id="{uid}-change">{m.membership_change_plan()}</b>
        <p>{changeRowLine(plan)}</p>
      </div>
      <button
        type="button"
        class="mem-more"
        aria-expanded={open === 'change'}
        aria-controls="{uid}-plans"
        onclick={() => toggle('change')}
      >
        {open === 'change' ? m.membership_close() : m.membership_see_plans()}
      </button>
    </li>
    {#if open === 'change'}
      <li class="mem-panel" id="{uid}-plans">
        <ul class="mem-opts">
          {#each options as option (option.id)}
            {@const chosen = change.chosen?.id === option.id}
            <li class="mem-opt" data-mine={option.mine ? '' : undefined} data-chosen={chosen ? '' : undefined}>
              <div><b>{option.name}</b><p>{option.cost}</p></div>
              {#if option.mine}
                <span class="mem-tag">{m.membership_your_tag()}</span>
              {:else if locked}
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
                      <button type="button" class="mem-btn" data-v="quiet" onclick={() => change.notNow()}>{m.membership_not_now()}</button>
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
    {#each cancelLine ? [cancelLine] : [] as line (line)}
      <li class="mem-row" data-row="cancel">
        <LogOutIcon />
        <div>
          <b class="mem-row__head" id="{uid}-cancel">{m.membership_cancel_row()}</b>
          <p>{line}</p>
        </div>
        <button
          type="button"
          class="mem-more"
          aria-expanded={open === 'cancel'}
          aria-controls="{uid}-cancel-in"
          onclick={() => toggle('cancel')}
        >
          {open === 'cancel' ? m.membership_close() : m.membership_cancel()}
        </button>
      </li>
      {#if open === 'cancel'}
        {@const until = plan.periodEnd ? formatSentenceDate(plan.periodEnd) : ''}
        <li class="mem-panel" id="{uid}-cancel-in">
          <p class="mem-panel__lead">{m.membership_cancel_lead()}</p>
          <ul class="mem-ticks">
            {#each cancelTicks(plan, boughtTitles) as tick (tick)}
              <li><CheckIcon /><span>{tick}</span></li>
            {/each}
          </ul>
          <p class="mem-acts">
            <button type="button" class="mem-btn" data-v="quiet" disabled={busy === 'cancel'} onclick={cancel}>
              {busy === 'cancel' ? m.membership_cancelling() : m.membership_cancel_on({ date: until })}
            </button>
            <button type="button" class="mem-btn" data-v="primary" onclick={() => (open = '')}>{m.membership_keep()}</button>
          </p>
        </li>
      {/if}
    {/each}
  </ul>
</section>
