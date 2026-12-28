/**
 * What a member does with their plan on Your membership (Codex-4mxee.10.7),
 * for either look: change it (previewed, then confirmed with the preview's own
 * figures), stay on the year, cancel, and keep it. Each look draws it; every
 * question to the server, and what is said of its answer, is here.
 *
 * Every write answers with the membership's new row, handed on (`onplan`);
 * nothing is read again, except the receipts once money has moved (`onpaid`),
 * and the plan itself when a write got no answer (`reread`).
 */
import { subscriptionStatusGrantsAccess } from '@codex/constants';
import { toast } from '$lib/components/ui/Toast';
import {
  cancelSubscription,
  changeSubscriptionTier,
  keepCurrentPlan,
  previewSubscriptionTierChange,
  reactivateSubscription,
} from '$lib/remote/subscription.remote';
import type { CurrentSubscription, TierChangePreview } from '$lib/types';
import { formatPrice, formatSentenceDate } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { membershipChangeInput } from './course-plans';
import {
  cancelRowLine,
  footOf,
  type MemberPlan,
  movedToast,
  optionsOf,
  type PlanOption,
  type SayPrice,
  type TierPrices,
} from './plan';
import { type MoveRefusal, PlanChange } from './plan-change.svelte';
import { type NotDone, sayUnconfirmed, wasAnswered } from './unconfirmed';

export interface HeldDeps {
  plan: () => MemberPlan;
  tiers: () => readonly TierPrices[];
  orgId: () => string;
  /** Arrived from For you's Switch to yearly: the yearly plan, chosen. */
  choose: () => 'year' | null;
  /** Null: it has ended, and they have none now. */
  onplan: (next: CurrentSubscription | null) => void;
  /** Money moved today (into yearly): the page reads its receipts again. */
  onpaid: () => void;
  /** A write got no answer: the page reads the plan again. Says whether it was read. */
  reread: () => Promise<boolean>;
  /** How the look says a price. */
  say?: SayPrice;
}

export type HeldPart = '' | 'change' | 'cancel';

type Answer =
  | { success: true; data: CurrentSubscription | null }
  | ({ success: false } & NotDone);

/** Why a move was refused, in words. */
export function refusalWords(why: MoveRefusal | null): string {
  if (why === 'declined') return m.membership_declined();
  if (why === 'cancelling') return m.membership_keep_first();
  return m.membership_refused();
}

export function createHeld(deps: HeldDeps) {
  const say = deps.say ?? formatPrice;
  const options = $derived(optionsOf(deps.plan(), deps.tiers(), say));
  const foot = $derived(footOf(deps.plan(), say));
  const cancelLine = $derived(cancelRowLine(deps.plan()));
  /** Cancelled: it is kept first, and changed after. In dispute: not at all. */
  const locked = $derived(
    deps.plan().standing === 'ends' || deps.plan().disputed
  );

  let open = $state<HeldPart>('');
  let busy = $state<'' | 'cancel' | 'keep' | 'stay'>('');

  const change = new PlanChange<
    PlanOption,
    TierChangePreview,
    CurrentSubscription
  >({
    preview: (option) =>
      previewSubscriptionTierChange({
        organizationId: deps.orgId(),
        newTierId: option.tierId,
        billingInterval: option.interval,
      }),
    commit: (option, preview) =>
      changeSubscriptionTier(
        membershipChangeInput(deps.orgId(), option, preview)
      ),
    done: (next, option, preview) => {
      const before = deps.plan();
      deps.onplan(next);
      open = '';
      const said = movedToast(option, preview, before, say);
      if (preview.takesEffect === 'now') {
        // Money moved now: no Undo; the receipt is the record.
        toast.success(said);
        deps.onpaid();
        return;
      }
      toast.add({
        title: said,
        variant: 'neutral',
        action: { label: m.you_undo(), onPress: () => void stay() },
      });
    },
    unconfirmed: async (_, preview) => {
      await sayUnconfirmed('change', deps.reread);
      open = '';
      // It may have been paid: then its receipt is there.
      if (preview.takesEffect === 'now') deps.onpaid();
    },
  });

  /** The year on the plan they are on. */
  const yearly = () => {
    const { tierId } = deps.plan();
    return options.find((o) => o.tierId === tierId && o.interval === 'year');
  };

  // For you's Switch to yearly: the plans open, the yearly one chosen.
  let arrived = false;
  $effect(() => {
    if (
      arrived ||
      deps.choose() !== 'year' ||
      deps.plan().interval !== 'month' ||
      locked
    )
      return;
    arrived = true;
    const option = yearly();
    if (!option) return;
    open = 'change';
    void change.choose(option);
  });

  function toggle(what: 'change' | 'cancel') {
    if (change.paying) return;
    change.notNow();
    open = open === what ? '' : what;
  }

  function close() {
    open = '';
  }

  function switchToYearly() {
    const option = yearly();
    if (!option) return;
    open = 'change';
    if (change.chosen?.id !== option.id) void change.choose(option);
  }

  async function write(
    what: 'cancel' | 'keep' | 'stay',
    send: () => Promise<Answer>
  ): Promise<{ next: CurrentSubscription | null } | null> {
    busy = what;
    const answer = await send().catch((): Answer => ({ success: false }));
    if (answer.success !== true) {
      if (wasAnswered(answer)) toast.error(m.membership_refused());
      else if (await sayUnconfirmed(what, deps.reread)) {
        // The plan as it is now: what was asked of the old one is put away.
        change.notNow();
        open = '';
      }
      busy = '';
      return null;
    }
    busy = '';
    deps.onplan(answer.data);
    return { next: answer.data };
  }

  async function cancel() {
    const { periodEnd, disputed, tierName, standing } = deps.plan();
    const done = await write('cancel', () =>
      cancelSubscription({ organizationId: deps.orgId() })
    );
    if (!done) return;
    open = '';
    // What is there now can also be a paused one left behind it.
    const { next } = done;
    if (!next || !subscriptionStatusGrantsAccess(next.status)) {
      toast.add({ title: m.membership_ended(), variant: 'neutral' });
      return;
    }
    const end = next.currentPeriodEnd ?? periodEnd;
    const until = end ? formatSentenceDate(end) : '';
    if (disputed) {
      // Closed already, and it cannot be taken back until that is settled.
      toast.add({
        title: m.membership_cancelled_ends({ name: tierName, date: until }),
        variant: 'neutral',
      });
      return;
    }
    toast.add({
      title:
        standing === 'due'
          ? m.membership_cancelled_paid({ date: until })
          : m.membership_cancelled({ date: until }),
      variant: 'neutral',
      action: { label: m.you_undo(), onPress: () => void keep() },
    });
  }

  async function keep() {
    const done = await write('keep', () =>
      reactivateSubscription({ organizationId: deps.orgId() })
    );
    const renews = done?.next?.currentPeriodEnd;
    if (renews) {
      toast.success(m.membership_kept({ date: formatSentenceDate(renews) }));
    }
  }

  async function stay() {
    const done = await write('stay', () =>
      keepCurrentPlan({ organizationId: deps.orgId() })
    );
    if (done) {
      toast.success(
        m.membership_kept_plan({
          plan: done.next?.tier?.name ?? deps.plan().tierName,
        })
      );
    }
  }

  return {
    change,
    get options() {
      return options;
    },
    get foot() {
      return foot;
    },
    get cancelLine() {
      return cancelLine;
    },
    get locked() {
      return locked;
    },
    get open() {
      return open;
    },
    get busy() {
      return busy;
    },
    toggle,
    close,
    switchToYearly,
    cancel,
    keep,
    stay,
  };
}
