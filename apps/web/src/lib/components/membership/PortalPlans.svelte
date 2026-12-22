<!--
  @component PortalPlans

  Your portal plans on Your membership (Codex-4mxee.10.7; home-you round U2,
  kit/you2.js `portalsPart`, `pp=panels`, picked): each portal's own plan as
  the membership card's shape on the portal's cover, over a ground of its own
  colours (read once from the cover; the deep until then). Its price, its
  renewal, what it opens, and its presses:

  - Change (only when the portal sells both): Monthly and Yearly, the
    membership's own preview-then-confirm (`PlanChange`), into yearly charged
    today, out of yearly waiting for the year's end.
  - Cancel: what you keep and until when, then Cancel on <date>; Undo puts it
    back (reactivate).
  - Keep <name> while it ends; Stay yearly while a move to monthly waits;
    Change card while a payment is due (nothing else until then).

  One panel open at a time, under its plan. Every write answers with the
  plan's new row, which replaces it here; nothing is read again.
-->
<script lang="ts">
  import type {
    CoursePlanBillingPreview,
    PlanPaymentMethod,
  } from '@codex/shared-types';
  import { SvelteSet } from 'svelte/reactivity';
  import { AlertCircleIcon, CheckIcon } from '$lib/components/ui/Icon';
  import { coverLights, rgbCss } from '$lib/components/ui/PortalWorld/world-colours';
  import { toast } from '$lib/components/ui/Toast';
  import {
    actsOf,
    billingOptions,
    coursePlanChangeInput,
    planView,
    retryOf,
    stayYearly,
  } from '$lib/membership/course-plans';
  import { type MoveRefusal, PlanChange } from '$lib/membership/plan-change.svelte';
  import { confirmWords, type Interval } from '$lib/membership/plan';
  import {
    cancelCourseSubscription,
    changeCoursePlanBilling,
    keepCoursePlanBilling,
    previewCoursePlanBillingChange,
    reactivateCourseSubscription,
  } from '$lib/remote/subscription.remote';
  import type { PortalLook } from '$lib/server/membership-page';
  import type { UserCourseSubscription } from '$lib/types';
  import { formatPrice, formatSentenceDate } from '$lib/utils/format';
  import { getThumbnailSrcset, getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    plans: UserCourseSubscription[];
    looks: readonly PortalLook[];
    cards: readonly PlanPaymentMethod[] | null;
    member: boolean;
    orgId: string;
    /** Change card: Stripe's page, then back here (the page's own press). */
    onchangecard: () => void;
    /** Money moved today (into yearly): the page reads its receipts again. */
    onpaid: () => void;
    cardOpening: boolean;
  }

  const { plans, looks, cards, member, orgId, onchangecard, onpaid, cardOpening }: Props = $props();

  const uid = $props.id();

  /** Each plan as the last answer about it says (a write's answer replaces it). */
  let shown = $state<UserCourseSubscription[]>([]);
  $effect.pre(() => {
    shown = [...plans];
  });

  const lookOf = (plan: UserCourseSubscription) =>
    looks.find((look) => look.courseId === plan.course.id) ?? null;

  /** Plans whose preview said the portal is not sold both ways. */
  const notSold = new SvelteSet<string>();

  let open = $state<{ id: string; what: 'change' | 'cancel' } | null>(null);
  let busy = $state<string | null>(null);

  function replace(next: UserCourseSubscription) {
    shown = shown.map((plan) => (plan.id === next.id ? next : plan));
  }

  type Target = { id: string; plan: UserCourseSubscription; interval: Interval };

  const change = new PlanChange<Target, CoursePlanBillingPreview, UserCourseSubscription>({
    preview: (target) =>
      previewCoursePlanBillingChange({
        courseSubscriptionId: target.plan.id,
        organizationId: orgId,
        billingInterval: target.interval,
      }),
    commit: (target, preview) =>
      changeCoursePlanBilling(
        coursePlanChangeInput(target.plan, orgId, target.interval, preview)
      ),
    done: (next, target, preview) => {
      replace(next);
      open = null;
      const name = target.plan.course.title;
      if (preview.takesEffect === 'now') {
        toast.success(
          m.membership_pp_done_yearly({
            name,
            due: formatPrice(preview.amountDueCents),
          })
        );
        onpaid();
        return;
      }
      toast.add({
        title: m.membership_pp_done_monthly({
          name,
          date: formatSentenceDate(target.plan.currentPeriodEnd),
        }),
        variant: 'neutral',
        action: { label: m.you_undo(), onPress: () => void stay(next) },
      });
    },
  });

  function refusalWords(why: MoveRefusal | null): string {
    if (why === 'not-sold') return m.membership_pp_not_sold();
    if (why === 'due') return m.membership_pp_due_first();
    if (why === 'declined') return m.membership_declined();
    return m.membership_refused();
  }

  // A preview that says the portal is not sold both ways takes Change away.
  $effect(() => {
    const chosen = change.chosen;
    if (change.refusal === 'not-sold' && chosen) notSold.add(chosen.plan.id);
  });

  function toggle(plan: UserCourseSubscription, what: 'change' | 'cancel') {
    change.notNow();
    open = open?.id === plan.id && open.what === what ? null : { id: plan.id, what };
  }

  async function stay(plan: UserCourseSubscription) {
    busy = plan.id;
    const answer = await stayYearly(plan, orgId, keepCoursePlanBilling);
    busy = null;
    if (!answer.ok) {
      toast.error(m.membership_refused());
      return;
    }
    replace(answer.plan);
    toast.success(m.membership_pp_stayed({ name: plan.course.title }));
  }

  async function cancel(plan: UserCourseSubscription) {
    busy = plan.id;
    const answer = await cancelCourseSubscription({ courseSubscriptionId: plan.id }).catch(
      () => ({ success: false as const })
    );
    busy = null;
    if (!answer.success) {
      toast.error(m.membership_refused());
      return;
    }
    replace(answer.data);
    open = null;
    toast.add({
      title: m.membership_pp_cancelled({
        name: plan.course.title,
        date: formatSentenceDate(plan.currentPeriodEnd),
      }),
      variant: 'neutral',
      action: { label: m.you_undo(), onPress: () => void keep(answer.data) },
    });
  }

  async function keep(plan: UserCourseSubscription) {
    busy = plan.id;
    const answer = await reactivateCourseSubscription({ courseSubscriptionId: plan.id }).catch(
      () => ({ success: false as const, detailsCode: undefined })
    );
    busy = null;
    if (!answer.success) {
      toast.error(
        'detailsCode' in answer && answer.detailsCode === 'COURSE_NOT_ON_SALE'
          ? m.membership_pp_off_sale()
          : m.membership_refused()
      );
      return;
    }
    replace(answer.data);
    toast.success(
      m.membership_pp_kept({
        name: plan.course.title,
        date: formatSentenceDate(answer.data.currentPeriodEnd),
      })
    );
  }

  /** H's `shortName`: a long name is "it" on its button. */
  const shortName = (name: string) => (name.length > 24 ? m.membership_pp_keep_it() : m.membership_pp_keep({ name }));

  /** The plan's own colours, read once from its cover (as Portals' cards are). */
  function lit(node: HTMLElement, cover: string | null) {
    if (!cover) return;
    coverLights(cover)
      .then(([a, b, c]) => {
        if (a) node.style.setProperty('--pp-c1', rgbCss(a));
        if (b) node.style.setProperty('--pp-c2', rgbCss(b));
        if (c) node.style.setProperty('--pp-c3', rgbCss(c));
        node.dataset.lit = 'on';
      })
      .catch(() => {
        // No colours (no CORS on the CDN): the deep ground stays.
      });
  }

</script>

<section class="mem-part mem-part--pp" data-pp="panels" aria-labelledby="{uid}-h">
  <h2 class="mem-h" id="{uid}-h">
    {m.membership_pp_title()} <span class="mem-count">{shown.length}</span>
  </h2>
  <p class="mem-quiet">
    {shown.length === 1
      ? member
        ? m.membership_pp_lede_one_member()
        : m.membership_pp_lede_one()
      : member
        ? m.membership_pp_lede_many_member()
        : m.membership_pp_lede_many()}
  </p>
  <ul class="mem-pps">
    {#each shown as plan (plan.id)}
      {@const view = planView(plan, lookOf(plan), retryOf(cards, 'course', plan.id))}
      {@const acts = actsOf(plan, notSold.has(plan.id))}
      {@const isOpen = open?.id === plan.id ? open.what : null}
      <li class="mem-pp" data-plan={plan.id} data-state={view.state} use:lit={view.cover}>
        {#if view.cover}
          <span class="mem-pp__cover" aria-hidden="true">
            <img
              src={getThumbnailUrl(view.cover, 'md')}
              srcset={getThumbnailSrcset(view.cover) || undefined}
              sizes="(min-width: 64rem) 22rem, 100vw"
              alt=""
            />
          </span>
        {/if}
        <div class="mem-pp__words">
          <p class="mem-plan__over">{m.membership_pp_over()}</p>
          <h3 class="mem-plan__name">{view.name}</h3>
          {#if view.price}<p class="mem-plan__price">{view.price}</p>{/if}
          <p class="mem-plan__text mem-plan__status" data-alert={view.state === 'failed' ? '' : undefined}>
            {#if view.state === 'failed'}<AlertCircleIcon />{/if}{view.status}
          </p>
          <p class="mem-plan__text mem-pp__opens">{view.opens}</p>
          <p class="mem-pp__acts">
            {#if acts.kind === 'keep'}
              <button type="button" class="mem-btn" data-v="on-media" disabled={busy === plan.id} onclick={() => keep(plan)}>
                {shortName(plan.course.title)}
              </button>
            {:else if acts.kind === 'card'}
              <button type="button" class="mem-btn" data-v="on-media" disabled={cardOpening} onclick={onchangecard}>
                {cardOpening ? m.membership_card_opening() : m.membership_change_card()}
              </button>
            {:else if acts.kind === 'stay'}
              <button type="button" class="mem-btn" data-v="on-media" disabled={busy === plan.id} onclick={() => stay(plan)}>
                {m.membership_stay_yearly()}
              </button>
            {:else if acts.kind === 'manage'}
              <!-- Change, or its Close while its panel is open: a "not sold" answer
                   takes Change away, but the open panel keeps its way out. -->
              {#if acts.change || isOpen === 'change'}
                <button
                  type="button"
                  class="mem-btn"
                  data-v="on-media"
                  aria-expanded={isOpen === 'change'}
                  aria-controls="{uid}-in-{plan.id}"
                  onclick={() => toggle(plan, 'change')}
                >
                  {isOpen === 'change' ? m.membership_close() : m.membership_pp_change()}
                </button>
              {/if}
              <button
                type="button"
                class="mem-btn"
                data-v="on-media"
                aria-expanded={isOpen === 'cancel'}
                aria-controls="{uid}-in-{plan.id}"
                onclick={() => toggle(plan, 'cancel')}
              >
                {isOpen === 'cancel' ? m.membership_close() : m.membership_pp_cancel()}
              </button>
            {/if}
          </p>
        </div>
      </li>
      {#each isOpen ? [isOpen] : [] as what (what)}
        <li class="mem-pp__under">
          <div class="mem-panel" id="{uid}-in-{plan.id}">
            {#if what === 'cancel'}
              {@const date = formatSentenceDate(plan.currentPeriodEnd)}
              <p class="mem-panel__lead">{m.membership_pp_cancel_lead({ name: plan.course.title })}</p>
              <ul class="mem-ticks">
                <li><CheckIcon /><span>{m.membership_pp_tick_open({ date })}</span></li>
                <li><CheckIcon /><span>{m.membership_pp_tick_close()}</span></li>
                {#if member}<li><CheckIcon /><span>{m.membership_pp_tick_member()}</span></li>{/if}
              </ul>
              <p class="mem-acts">
                <button type="button" class="mem-btn" data-v="quiet" disabled={busy === plan.id} onclick={() => cancel(plan)}>
                  {busy === plan.id ? m.membership_cancelling() : m.membership_cancel_on({ date })}
                </button>
                <button type="button" class="mem-btn" data-v="primary" onclick={() => (open = null)}>
                  {shortName(plan.course.title)}
                </button>
              </p>
            {:else}
              <ul class="mem-opts">
                {#each billingOptions(plan) as option (option.id)}
                  {@const chosen = change.chosen?.id === option.id}
                  <li class="mem-opt" data-mine={option.mine ? '' : undefined} data-chosen={chosen ? '' : undefined}>
                    <div>
                      <b>{option.name}</b>
                      <!-- The other billing's price is the preview's: the plan
                           read carries only what this plan bills now. -->
                      {#if option.mine && view.price}<p>{view.price}</p>{/if}
                    </div>
                    {#if option.mine}
                      <span class="mem-tag">{m.membership_your_tag()}</span>
                    {:else}
                      <button
                        type="button"
                        class="mem-btn"
                        data-v="quiet"
                        aria-pressed={chosen}
                        onclick={() => change.choose({ id: option.id, plan, interval: option.interval })}
                      >
                        {m.membership_choose()}
                      </button>
                    {/if}
                    {#if chosen}
                      <div
                        class="mem-confirm"
                        role="group"
                        aria-label={m.membership_pp_move_label({ name: plan.course.title, interval: option.name.toLowerCase() })}
                        aria-busy={change.phase === 'previewing' || change.phase === 'paying'}
                      >
                        {#if change.moved}<p class="mem-quiet">{m.membership_price_moved()}</p>{/if}
                        {#each change.preview ? [change.preview] : [] as preview (preview.prorationDate)}
                          {@const words = confirmWords(
                            { tierId: plan.id, name: option.name, interval: option.interval },
                            { ...preview, newRecurringInterval: option.interval },
                            { tierId: plan.id, periodEnd: plan.currentPeriodEnd }
                          )}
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
            {/if}
          </div>
        </li>
      {/each}
    {/each}
  </ul>
</section>
