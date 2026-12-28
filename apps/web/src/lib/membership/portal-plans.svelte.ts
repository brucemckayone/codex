/**
 * What somebody does with a portal's own plan on Your membership
 * (Codex-4mxee.10.7, home-you U2), for either look: change how it is paid
 * (only when the portal sells both ways), stay on the year, cancel, and keep
 * it. One part open at a time. Every write answers with the plan's new row,
 * which replaces it here; nothing is read again, unless a write got no answer.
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
import {
  actsOf,
  coursePlanChangeInput,
  endsAtOnce,
  stayYearly,
} from './course-plans';
import type { Interval, SayPrice } from './plan';
import { type MoveRefusal, PlanChange } from './plan-change.svelte';
import { type NotDone, sayUnconfirmed, wasAnswered } from './unconfirmed';

export interface PortalPlansDeps {
  plans: () => readonly UserCourseSubscription[];
  orgId: () => string;
  /** Money moved today (into yearly): the page reads its receipts again. */
  onpaid: () => void;
  /** A write got no answer: the page reads the plans again. Says whether they were read. */
  reread: () => Promise<boolean>;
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

  /** One that has ended is on the page no more. */
  function replace(next: UserCourseSubscription) {
    shown =
      next.status === 'cancelled'
        ? shown.filter(({ id }) => id !== next.id)
        : shown.map((plan) => (plan.id === next.id ? next : plan));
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
    unconfirmed: async (_, preview) => {
      await sayUnconfirmed('portal plan: change', deps.reread);
      open = null;
      // It may have been paid: then its receipt is there.
      if (preview.takesEffect === 'now') deps.onpaid();
    },
  });

  // A preview that says the portal is not sold both ways takes Change away.
  $effect(() => {
    const chosen = change.chosen;
    if (change.refusal === 'not-sold' && chosen) notSold.add(chosen.plan.id);
  });

  function toggle(plan: UserCourseSubscription, what: 'change' | 'cancel') {
    if (change.paying) return;
    change.notNow();
    open =
      open?.id === plan.id && open.what === what ? null : { id: plan.id, what };
  }

  function close() {
    open = null;
  }

  /** Refused, or nobody answered: each is said as what it is. */
  async function notDone(
    what: 'stay' | 'cancel' | 'keep',
    failure: NotDone,
    refused = m.membership_refused()
  ) {
    if (wasAnswered(failure)) toast.error(refused);
    else if (await sayUnconfirmed(`portal plan: ${what}`, deps.reread)) {
      // The plan as it is now: what was asked of the old one is put away.
      change.notNow();
      open = null;
    }
    busy = null;
  }

  async function stay(plan: UserCourseSubscription) {
    busy = plan.id;
    const answer = await stayYearly(plan, deps.orgId(), keepCoursePlanBilling);
    if (answer.ok !== true) return notDone('stay', answer);
    busy = null;
    replace(answer.plan);
    toast.success(m.membership_pp_stayed({ name: plan.course.title }));
  }

  async function cancel(plan: UserCourseSubscription) {
    busy = plan.id;
    const answer = await cancelCourseSubscription({
      courseSubscriptionId: plan.id,
    }).catch(() => ({ success: false as const, code: undefined }));
    if (answer.success !== true) return notDone('cancel', answer);
    busy = null;
    replace(answer.data);
    open = null;
    if (answer.data.status === 'cancelled') {
      toast.add({
        title: m.membership_pp_ended({ name: plan.course.title }),
        variant: 'neutral',
      });
      return;
    }
    const said = {
      name: plan.course.title,
      date: formatSentenceDate(answer.data.currentPeriodEnd),
    };
    if (plan.disputedAt !== null) {
      // Closed already, and it cannot be taken back until that is settled.
      toast.add({
        title: m.membership_cancelled_ends(said),
        variant: 'neutral',
      });
      return;
    }
    toast.add({
      // It was to end at once, and was paid for in that very moment.
      title: endsAtOnce(plan)
        ? m.membership_pp_cancelled_paid(said)
        : m.membership_pp_cancelled(said),
      variant: 'neutral',
      action: { label: m.you_undo(), onPress: () => void keep(answer.data) },
    });
  }

  async function keep(plan: UserCourseSubscription) {
    busy = plan.id;
    const answer = await reactivateCourseSubscription({
      courseSubscriptionId: plan.id,
    }).catch(() => ({
      success: false as const,
      code: undefined,
      detailsCode: undefined,
    }));
    if (answer.success !== true) {
      return notDone(
        'keep',
        answer,
        answer.detailsCode === 'COURSE_NOT_ON_SALE'
          ? m.membership_pp_off_sale()
          : undefined
      );
    }
    busy = null;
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
