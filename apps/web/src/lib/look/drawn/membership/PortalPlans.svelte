<!--
  @component Their portals' own plans, apart from a membership: each a quiet
  line with its engraving, its price, where it stands, and what can be done
  with it. What each press does is `$lib/membership/portal-plans.svelte`'s.
-->
<script lang="ts">
  import { billingOptions, planCancelGo, planCancelTicks, planView, retryOf } from '$lib/membership/course-plans';
  import type { OpenedMembership } from '$lib/membership/opened.svelte';
  import { confirmWords } from '$lib/membership/plan';
  import { createPortalPlans, keepWords, planRefusalWords } from '$lib/membership/portal-plans.svelte';
  import type { TopicPortal } from '$lib/topics/page';
  import type { UserCourseSubscription } from '$lib/types';
  import { formatPriceSaid } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import Confirm from './Confirm.svelte';
  import { focusOn } from './focus';
  import Quiet from './Quiet.svelte';
  import Ticks from './Ticks.svelte';

  interface Props {
    opened: OpenedMembership;
    orgId: string;
    /** The space's portals, for each one's engraving; empty until they are in. */
    portals: readonly TopicPortal[];
  }

  const { opened, orgId, portals }: Props = $props();
  const uid = $props.id();

  const held = createPortalPlans({
    plans: () => opened.plansHeld,
    orgId: () => orgId,
    onpaid: () => void opened.paid(),
    reread: () => opened.rereadPlans(),
    say: formatPriceSaid,
  });
  const { change } = held;
  const member = $derived(opened.member !== null);

  const nameId = (plan: UserCourseSubscription) => `${uid}-${plan.id}`;
  const askId = (plan: UserCourseSubscription, what: string) => `${uid}-${plan.id}-${what}`;
  const lookOf = (plan: UserCourseSubscription) => opened.looks.find((look) => look.courseId === plan.course.id) ?? null;
  const otherOf = (plan: UserCourseSubscription) => billingOptions(plan).find((option) => !option.mine);

  const lede = $derived(
    held.shown.length === 1
      ? member
        ? m.membership_pp_lede_one_member()
        : m.membership_pp_lede_one()
      : member
        ? m.membership_pp_lede_many_member()
        : m.membership_pp_lede_many()
  );

  function ask(plan: UserCourseSubscription, what: 'change' | 'cancel') {
    const open = held.openOf(plan) === what;
    held.toggle(plan, what);
    const other = otherOf(plan);
    if (!open && what === 'change' && other) {
      void change.choose({ id: other.id, plan, interval: other.interval });
    }
    void focusOn(open ? askId(plan, what) : nameId(plan));
  }
  /** Something was asked of the server; if it was done, what was pressed is gone. */
  async function did(plan: UserCourseSubscription, what: () => Promise<void>) {
    if (held.busy) return;
    await what();
    if (!held.openOf(plan)) await focusOn(held.shown.some(({ id }) => id === plan.id) ? nameId(plan) : `${uid}-h`);
  }
  function onkeydown(event: KeyboardEvent, plan: UserCourseSubscription) {
    const what = held.openOf(plan);
    if (event.key === 'Escape' && what && !held.busy && change.phase !== 'paying') ask(plan, what);
  }
</script>

{#snippet cancelling(plan: UserCourseSubscription)}
  <button type="button" class="mb__q ink-under" id={askId(plan, 'cancel')} aria-expanded="false" onclick={() => ask(plan, 'cancel')}>
    {m.membership_pp_cancel()}<span class="hid">, {plan.course.title}</span>
  </button>
{/snippet}

{#if held.shown.length > 0}
<section class="mb__plans" aria-labelledby="{uid}-h">
  <h2 class="mb__h" id="{uid}-h" tabindex="-1">{m.membership_pp_title()}{#if held.shown.length > 1}{' '}<small>{held.shown.length}</small>{/if}</h2>
  <p class="mb__s">{lede}</p>
  <div class="mb__lines">
    {#each held.shown as plan (plan.id)}
      {@const view = planView(plan, lookOf(plan), retryOf(opened.cardList, 'course', plan.id), formatPriceSaid)}
      {@const acts = held.actsOf(plan)}
      {@const isOpen = held.openOf(plan)}
      {@const other = otherOf(plan)}
      {@const engraving = portals.find((portal) => portal.courseId === plan.course.id)?.coverEngraving}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div onkeydown={(event) => onkeydown(event, plan)}>
        <Quiet id={nameId(plan)} title={view.name} level={3}>
          {#snippet beside()}
            {#if engraving || view.cover}<span class="mb__art"><Engraving {engraving} cover={view.cover} sizes="15rem" /></span>{/if}
          {/snippet}
          <p>{#if view.price}<b>{m.drawn_mb_pays({ price: view.price })}</b>{' '}{/if}{view.status}</p>
          {#if view.opens}<p class="mb__note">{view.opens}</p>{/if}
          {#if isOpen === 'change' && other}
            <Confirm
              {change}
              label={m.membership_pp_move_label({ name: view.name, interval: other.name.toLowerCase() })}
              words={(preview) =>
                confirmWords(
                  { tierId: plan.id, name: other.name, interval: other.interval },
                  { ...preview, newRecurringInterval: other.interval },
                  { tierId: plan.id, periodEnd: plan.currentPeriodEnd },
                  formatPriceSaid
                )}
              refused={planRefusalWords}
              onyes={() => did(plan, () => change.confirm())}
              onno={() => ask(plan, 'change')}
            />
          {:else if isOpen === 'cancel'}
            <div class="mb__sure">
              <p>{m.membership_pp_cancel_lead({ name: view.name })}</p>
              <!-- Paused it is closed already: nothing closes with it. -->
              <Ticks ticks={planCancelTicks(plan, member)} closes={plan.status === 'paused' ? -1 : 1} />
              <div class="mb__act">
                <button type="button" class="dr-btn" aria-disabled={held.busy === plan.id} onclick={() => did(plan, () => held.cancel(plan))}>
                  {held.busy === plan.id ? m.membership_cancelling() : planCancelGo(plan)}
                </button>
                <button type="button" class="mb__q ink-under" onclick={() => ask(plan, 'cancel')}>{keepWords(view.name)}</button>
              </div>
            </div>
          {:else if acts.kind !== 'ending'}
            <div class="mb__act">
              {#if acts.kind === 'keep'}
                <button type="button" class="dr-btn" aria-disabled={held.busy === plan.id} onclick={() => did(plan, () => held.keep(plan))}>{keepWords(view.name)}</button>
              {:else if acts.kind === 'card'}
                <button type="button" class="mb__q ink-under" disabled={opened.cardOpening} onclick={opened.changeCard}>
                  {opened.cardOpening ? m.membership_card_opening() : m.membership_change_card()}
                </button>
                {@render cancelling(plan)}
              {:else if acts.kind === 'stay'}
                <button type="button" class="mb__q ink-under" disabled={held.busy === plan.id} onclick={() => did(plan, () => held.stay(plan))}>{m.membership_stay_yearly()}</button>
              {:else}
                {#if acts.change && other}
                  <button type="button" class="mb__q ink-under" id={askId(plan, 'change')} aria-expanded="false" onclick={() => ask(plan, 'change')}>
                    {other.interval === 'year' ? m.drawn_mb_year_go() : m.drawn_mb_month_go()}<span class="hid">, {view.name}</span>
                  </button>
                {/if}
                {@render cancelling(plan)}
              {/if}
            </div>
          {/if}
        </Quiet>
      </div>
    {/each}
  </div>
</section>
{/if}
