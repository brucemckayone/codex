/**
 * What somebody does with a portal's own plan on Your membership
 * (Codex-4mxee.10.7, home-you U2), for either look: change how it is paid
 * (only when the portal sells both ways), stay on the year, cancel, and keep
 * it. One part open at a time. Every write answers with the plan's new row,
 * which replaces it here; nothing is read again.
 */
import type { CoursePlanBillingPreview } from '@codex/shared-types';
import { SvelteSet } from 'svelte/reactivity';
import { toast } from '$lib/components/ui/Toast';
import {
  cancelCourseSubscription,
  changeCoursePlanBilling,
  keepCoursePlanBilling,
  previewCoursePlanBillingChange,
  reactivateCourseSubscription,
} from '$lib/remote/subscription.remote';
import type { UserCourseSubscription } from '$lib/types';
import { formatPrice, formatSentenceDate } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { actsOf, coursePlanChangeInput, stayYearly } from './course-plans';
import type { Interval, SayPrice } from './plan';
import { type MoveRefusal, PlanChange } from './plan-change.svelte';

export interface PortalPlansDeps {
  plans: () => readonly UserCourseSubscription[];
  orgId: () => string;
  /** Money moved today (into yearly): the page reads its receipts again. */
  onpaid: () => void;
  /** How the look says a price. */
  say?: SayPrice;
}

export interface PlanTarget {
  id: string;
  plan: UserCourseSubscription;
  interval: Interval;
}

/** Why a move was refused, in words. */
export function planRefusalWords(why: MoveRefusal | null): string {
  if (why === 'not-sold') return m.membership_pp_not_sold();
  if (why === 'due') return m.membership_pp_due_first();
  if (why === 'declined') return m.membership_declined();
  return m.membership_refused();
}

/** H's `shortName`: a long name is "it" on its button. */
export const keepWords = (name: string): string =>
  name.length > 24 ? m.membership_pp_keep_it() : m.membership_pp_keep({ name });

export function createPortalPlans(deps: PortalPlansDeps) {
  const say = deps.say ?? formatPrice;
  /** Each plan as the last answer about it says (a write's answer replaces it). */
  let shown = $state<UserCourseSubscription[]>([]);
  $effect.pre(() => {
    shown = [...deps.plans()];
  });

  /** Plans whose preview said the portal is not sold both ways. */
  const notSold = new SvelteSet<string>();

  let open = $state<{ id: string; what: 'change' | 'cancel' } | null>(null);
  let busy = $state<string | null>(null);

  function replace(next: UserCourseSubscription) {
    shown = shown.map((plan) => (plan.id === next.id ? next : plan));
  }

  const change = new PlanChange<
    PlanTarget,
    CoursePlanBillingPreview,
    UserCourseSubscription
  >({
    preview: (target) =>
      previewCoursePlanBillingChange({
        courseSubscriptionId: target.plan.id,
        organizationId: deps.orgId(),
        billingInterval: target.interval,
      }),
    commit: (target, preview) =>
      changeCoursePlanBilling(
        coursePlanChangeInput(
          target.plan,
          deps.orgId(),
          target.interval,
          preview
        )
      ),
    done: (next, target, preview) => {
      replace(next);
      open = null;
      const name = target.plan.course.title;
      if (preview.takesEffect === 'now') {
        toast.success(
          m.membership_pp_done_yearly({
            name,
            due: say(preview.amountDueCents),
          })
        );
        deps.onpaid();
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

  // A preview that says the portal is not sold both ways takes Change away.
  $effect(() => {
    const chosen = change.chosen;
    if (change.refusal === 'not-sold' && chosen) notSold.add(chosen.plan.id);
  });

  function toggle(plan: UserCourseSubscription, what: 'change' | 'cancel') {
    change.notNow();
    open =
      open?.id === plan.id && open.what === what ? null : { id: plan.id, what };
  }

  function close() {
    open = null;
  }

  async function stay(plan: UserCourseSubscription) {
    busy = plan.id;
    const answer = await stayYearly(plan, deps.orgId(), keepCoursePlanBilling);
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
    const answer = await cancelCourseSubscription({
      courseSubscriptionId: plan.id,
    }).catch(() => ({ success: false as const }));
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
    const answer = await reactivateCourseSubscription({
      courseSubscriptionId: plan.id,
    }).catch(() => ({ success: false as const, detailsCode: undefined }));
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

  return {
    change,
    get shown() {
      return shown;
    },
    get busy() {
      return busy;
    },
    /** What this one has open. */
    openOf: (plan: UserCourseSubscription) =>
      open?.id === plan.id ? open.what : null,
    /** What it offers to be pressed. */
    actsOf: (plan: UserCourseSubscription) =>
      actsOf(plan, notSold.has(plan.id)),
    toggle,
    close,
    stay,
    cancel,
    keep,
  };
}
