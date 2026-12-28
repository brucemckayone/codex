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

  One panel open at a time, under its plan. What each press does is
  `$lib/membership/portal-plans.svelte`, shared with the drawn look.
-->
<script lang="ts">
  import type { PlanPaymentMethod } from '@codex/shared-types';
  import { AlertCircleIcon, CheckIcon } from '$lib/components/ui/Icon';
  import { coverLights, rgbCss } from '$lib/components/ui/PortalWorld/world-colours';
  import { billingOptions, type PlanState, planCancelTicks, planView, retryOf } from '$lib/membership/course-plans';
  import { confirmWords } from '$lib/membership/plan';
  import {
    createPortalPlans,
    keepWords,
    planRefusalWords,
  } from '$lib/membership/portal-plans.svelte';
  import type { PortalLook } from '$lib/server/membership-page';
  import type { UserCourseSubscription } from '$lib/types';
  import { formatSentenceDate } from '$lib/utils/format';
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
    /** A write got no answer: the page reads the plans again. */
    reread: () => Promise<boolean>;
    cardOpening: boolean;
  }

  const { plans, looks, cards, member, orgId, onchangecard, onpaid, reread, cardOpening }: Props = $props();

  const uid = $props.id();

  const held = createPortalPlans({
    plans: () => plans,
    orgId: () => orgId,
    onpaid: () => onpaid(),
    reread: () => reread(),
  });
  const { change, toggle, stay, cancel, keep } = held;

  const lookOf = (plan: UserCourseSubscription) =>
    looks.find((look) => look.courseId === plan.course.id) ?? null;

  /** Something is wrong with its payment: the line has its sign. */
  const alerts = (state: PlanState) => state === 'failed' || state === 'disputed';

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
    {m.membership_pp_title()} <span class="mem-count">{held.shown.length}</span>
  </h2>
  <p class="mem-quiet">
    {held.shown.length === 1
      ? member
        ? m.membership_pp_lede_one_member()
        : m.membership_pp_lede_one()
      : member
        ? m.membership_pp_lede_many_member()
        : m.membership_pp_lede_many()}
  </p>
  <ul class="mem-pps">
    {#each held.shown as plan (plan.id)}
      {@const view = planView(plan, lookOf(plan), retryOf(cards, 'course', plan.id))}
      {@const acts = held.actsOf(plan)}
      {@const isOpen = held.openOf(plan)}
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
          <p class="mem-plan__text mem-plan__status" data-alert={alerts(view.state) ? '' : undefined}>
            {#if alerts(view.state)}<AlertCircleIcon />{/if}{view.status}
          </p>
          {#if view.opens}<p class="mem-plan__text mem-pp__opens">{view.opens}</p>{/if}
          <p class="mem-pp__acts">
            {#if acts.kind === 'keep'}
              <button type="button" class="mem-btn" data-v="on-media" disabled={held.busy === plan.id} onclick={() => keep(plan)}>
                {keepWords(plan.course.title)}
              </button>
            {:else if acts.kind === 'card'}
              <button type="button" class="mem-btn" data-v="on-media" disabled={cardOpening} onclick={onchangecard}>
                {cardOpening ? m.membership_card_opening() : m.membership_change_card()}
              </button>
            {:else if acts.kind === 'stay'}
              <button type="button" class="mem-btn" data-v="on-media" disabled={held.busy === plan.id} onclick={() => stay(plan)}>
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
                {#each planCancelTicks(plan, member) as tick (tick)}
                  <li><CheckIcon /><span>{tick}</span></li>
                {/each}
              </ul>
              <p class="mem-acts">
                <button type="button" class="mem-btn" data-v="quiet" disabled={held.busy === plan.id} onclick={() => cancel(plan)}>
                  {held.busy === plan.id ? m.membership_cancelling() : m.membership_cancel_on({ date })}
                </button>
                <button type="button" class="mem-btn" data-v="primary" onclick={held.close}>
                  {keepWords(plan.course.title)}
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
                          <p class="mem-err" role="alert"><AlertCircleIcon /><span>{planRefusalWords(change.refusal)}</span></p>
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
