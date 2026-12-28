/** What is said of the people inside a portal. */
import type {
  PortalDocStage,
  PortalInside,
  PortalPeople,
} from '@codex/shared-types';
import { joinNames } from '$lib/components/studio/plan-picker/select-from-tier';
import { formatCleanPrice } from '$lib/page-builder/offer-paths';
import * as m from '$paraglide/messages';

const some = (
  count: number,
  one: () => string,
  more: (of: { count: number }) => string
): string[] => (count ? [count === 1 ? one() : more({ count })] : []);

export const insideOf = ({
  bought,
  given,
  monthly,
  members,
}: PortalInside): number => bought + given + monthly + members;

export function headOf(inside: number): string {
  if (!inside) return m.portal_maker_people_none();
  return inside === 1
    ? m.portal_maker_people_inside_one()
    : m.portal_maker_people_inside({ count: inside });
}

/** How they got in. Each is counted once, so these add up to all of them. */
export function kindsOf({
  bought,
  given,
  monthly,
  members,
}: PortalInside): string {
  const said = [
    ...some(
      bought,
      m.portal_maker_people_bought_one,
      m.portal_maker_people_bought
    ),
    ...some(
      monthly,
      m.portal_maker_people_monthly_one,
      m.portal_maker_people_monthly
    ),
    ...some(
      members,
      m.portal_maker_people_members_one,
      m.portal_maker_people_members
    ),
    ...some(
      given,
      m.portal_maker_people_given_one,
      m.portal_maker_people_given
    ),
  ];
  return said.length ? `${joinNames(said)}.` : '';
}

export const finishedOf = (count: number): string =>
  some(
    count,
    m.portal_maker_people_finished_one,
    m.portal_maker_people_finished
  )[0] ?? m.portal_maker_people_finished_none();

/** What the time asked about changes: what was paid, and who was here. */
export function timeOf({ earned, active }: PortalPeople): string {
  const paid = earned
    ? m.portal_maker_people_paid({ amount: formatCleanPrice(earned) })
    : m.portal_maker_people_paid_none();
  const here =
    some(
      active,
      m.portal_maker_people_here_one,
      m.portal_maker_people_here
    )[0] ?? m.portal_maker_people_here_none();
  return `${paid} ${here}`;
}

export interface Come {
  stage: PortalDocStage;
  /** Null while it isn't known. */
  people: number | null;
}

/** How many have come as far as each stage that visitors have now. */
export function comeOf(
  stages: readonly PortalDocStage[],
  reached: PortalPeople['reached'] | undefined
): Come[] {
  const by = new Map(reached?.map((one) => [one.stageId, one.people]));
  return stages.map((stage) => ({
    stage,
    people: reached ? (by.get(stage.id) ?? 0) : null,
  }));
}

export function reachedOf(people: number, i: number): string {
  if (!people) return m.portal_maker_people_reached_none();
  return i
    ? m.portal_maker_people_reached({ count: people })
    : m.portal_maker_people_began({ count: people });
}

/**
 * The stage most people have not gone on to: its place, and how many stayed
 * before it. One person is no pattern, and is not spoken of.
 */
export function gapOf(
  come: readonly Come[]
): { at: number; people: number } | null {
  let gap: { at: number; people: number } | null = null;
  come.forEach(({ people }, at) => {
    const before = come[at - 1]?.people ?? 0;
    const stayed = before - (people ?? 0);
    if (stayed > Math.max(1, gap?.people ?? 0)) gap = { at, people: stayed };
  });
  return gap;
}
