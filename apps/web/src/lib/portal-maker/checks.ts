/**
 * What is said before a publish: what stands in its way (`portalNeeds` decides,
 * here and on the server), and what is only worth a look first.
 */
import type {
  OpenPortal,
  PortalDoc,
  PortalMembership,
  PortalNeed,
  PortalPieceNamed,
} from '@codex/shared-types';
import { joinNames } from '$lib/components/studio/plan-picker/select-from-tier';
import { formatCleanPrice } from '$lib/page-builder/offer-paths';
import * as m from '$paraglide/messages';
import { isOurs } from './ours';
import { stageName } from './path-moves';
import type { MakerStep } from './row-words';

export interface Check {
  /** Its own, among all of them. */
  key: string;
  text: string;
  /** Where it is put right, and what the press there is called; none when only somebody else can. */
  step?: MakerStep;
  act?: string;
  /** A stage to open there. */
  stage?: string;
  /** A practice that can be published from here. */
  piece?: string;
  /** Words that can be put right from here. */
  mend?: (doc: PortalDoc) => void;
}

interface Around {
  pieces: Readonly<Record<string, PortalPieceNamed>>;
  memberships: readonly PortalMembership[];
  /** As visitors have it; null when it was never published. */
  live: PortalDoc | null;
  payoutsOf: OpenPortal['payoutsOf'];
}

const STANDING = ['name', 'practice', 'way_in', 'price', 'payouts'] as const;
type Standing = (typeof STANDING)[number];

const FINE: Record<Standing, () => string> = {
  name: m.portal_maker_check_name,
  practice: m.portal_maker_check_practice,
  way_in: m.portal_maker_check_way_in,
  price: m.portal_maker_check_price,
  payouts: m.portal_maker_check_payouts,
};

/** Its only way in is kept for those who have it: nobody new can buy that one. */
function hiddenWays(doc: PortalDoc, { memberships }: Around): string[] {
  return doc.price.memberships.flatMap((id) => {
    const one = memberships.find((membership) => membership.id === id);
    return one?.hidden ? [one.name] : [];
  });
}

/** What is missing, said, with the way to put it right. */
export function missingOf(
  need: PortalNeed,
  doc: PortalDoc,
  around: Around
): Check {
  const say = (text: string, step: MakerStep, act: string): Check => ({
    key: need,
    text,
    step,
    act,
  });
  if (need.startsWith('gone:')) {
    const id = need.slice('gone:'.length);
    const see = m.portal_maker_check_gone_see();
    if (doc.film === id)
      return say(m.portal_maker_check_gone_film(), 'about', see);
    const title =
      around.pieces[id]?.title || m.portal_maker_change_piece_gone();
    return {
      ...say(m.portal_maker_check_gone({ title }), 'path', see),
      stage: doc.stages.find(({ practices }) =>
        practices.some(({ content }) => content === id)
      )?.id,
    };
  }
  switch (need) {
    case 'name':
      return say(
        m.portal_maker_check_name_not(),
        'about',
        m.portal_maker_act_name()
      );
    case 'practice':
      return say(
        m.portal_maker_check_practice_not(),
        'path',
        doc.stages.length
          ? m.portal_maker_act_practice()
          : m.portal_maker_act_stage()
      );
    case 'way_in': {
      const hidden = hiddenWays(doc, around);
      return say(
        hidden.length
          ? m.portal_maker_check_way_in_hidden({ names: joinNames(hidden) })
          : m.portal_maker_check_way_in_not(),
        'price',
        m.portal_maker_act_price()
      );
    }
    case 'price':
      return say(
        m.portal_maker_check_price_not(),
        'price',
        m.portal_maker_act_price()
      );
    case 'plan': {
      const now = around.live?.price;
      return {
        key: need,
        text: now?.monthly
          ? m.portal_maker_check_plan_now({
              monthly: formatCleanPrice(now.monthly),
              yearly: formatCleanPrice(now.yearly ?? 0),
            })
          : m.portal_maker_check_plan_not(),
        act: now?.monthly
          ? m.portal_maker_out_put_back()
          : m.portal_maker_act_plan_off(),
        step: 'price',
        mend: ({ price }) => {
          price.monthly = now?.monthly ?? null;
          price.yearly = now?.yearly ?? null;
        },
      };
    }
    case 'payouts': {
      const whose = around.payoutsOf;
      if (whose.you === false)
        return {
          key: need,
          text: whose.name
            ? m.portal_maker_check_payouts_theirs({ name: whose.name })
            : m.portal_maker_check_payouts_somebodys(),
        };
      return say(
        m.portal_maker_check_payouts_yours(),
        'price',
        m.portal_maker_act_payouts()
      );
    }
    default:
      return say(
        m.portal_maker_check_page_not(),
        'page',
        m.portal_maker_act_page()
      );
  }
}

/** What a portal that was never on sale has already, beside what it misses. */
export function hasAlready(
  needs: readonly PortalNeed[],
  doc: PortalDoc
): string[] {
  const free = !doc.price.once && !doc.price.monthly;
  return STANDING.filter(
    (one) =>
      !needs.includes(one) &&
      // A price that isn't there is neither right nor wrong, and needs no payouts.
      !(free && (one === 'price' || one === 'payouts'))
  ).map((one) => FINE[one]());
}

// ── Worth a look ─────────────────────────────────────────────────────────────

const NUMBERS =
  'no one two three four five six seven eight nine ten eleven twelve'.split(
    ' '
  );
const COUNTED =
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)( \w+)? (practices?|stages?)\b/gi;

/** "Four practices", where there are five by now. */
function miscounted(doc: PortalDoc): Check[] {
  const counts = {
    stage: doc.stages.length,
    practice: doc.stages.reduce((n, stage) => n + stage.practices.length, 0),
  };
  return (['line', 'forYou', 'needs'] as const).flatMap((field) =>
    [...doc[field].matchAll(COUNTED)].flatMap((found): Check[] => {
      const [said, number = '', , what = ''] = found;
      const count = counts[/^stage/i.test(what) ? 'stage' : 'practice'];
      const digits = /\d/.test(number);
      const is = digits ? +number : NUMBERS.indexOf(number.toLowerCase());
      // "One practice a day" is no count of them, and one is never many.
      if (is === count || is < 2 || count < 2) return [];
      const word = digits ? `${count}` : (NUMBERS[count] ?? `${count}`);
      const now = /^[A-Z]/.test(number)
        ? word.replace(/^./, (letter) => letter.toUpperCase())
        : word;
      const at = found.index;
      return [
        {
          key: `says:${field}:${at}`,
          text: m.portal_maker_check_says({ said, count }),
          act: m.portal_maker_check_says_fix({ now: word }),
          mend: (draft) => {
            const text = draft[field];
            if (text.slice(at, at + number.length) !== number) return;
            draft[field] =
              text.slice(0, at) + now + text.slice(at + number.length);
          },
        },
      ];
    })
  );
}

/** Our own starter sentences that a visitor would read as the creator's. */
function oursOn(doc: PortalDoc): number {
  const { guide } = doc;
  return [
    doc.line,
    ...doc.forYou.split('\n'),
    doc.needs,
    ...doc.after,
    guide.name,
    guide.role,
    guide.words,
    ...doc.voices.flatMap(({ text, by }) => [text, by]),
    ...doc.faq.flatMap(({ question, answer }) => [question, answer]),
  ].filter((words) => isOurs(doc, words)).length;
}

/** `today`: its page shows our own starter sentences; a drawn one skips them. */
export function worthALook(
  doc: PortalDoc,
  { pieces }: Pick<Around, 'pieces'>,
  today: boolean
): Check[] {
  const checks: Check[] = [];
  doc.stages.forEach((stage, i) => {
    const name = stageName(stage, i);
    const at = { step: 'path' as const, stage: stage.id };
    if (!stage.practices.length)
      checks.push({
        key: `empty:${stage.id}`,
        text: m.portal_maker_check_empty({ name }),
        act: m.portal_maker_act_practice(),
        ...at,
      });
    for (const { content } of stage.practices) {
      const piece = pieces[content];
      // One that was deleted stands in the way, and is said there.
      if (!piece || piece.gone) continue;
      const { title } = piece;
      if (!piece.published)
        checks.push({
          key: `unpublished:${content}`,
          text: m.portal_maker_check_unpublished({ title, name }),
          act: m.portal_maker_check_publish_it(),
          piece: content,
        });
      else if (piece.leavesLibrary)
        checks.push({
          key: `leaves:${content}`,
          text: m.portal_maker_check_leaves({ title }),
          act: m.portal_maker_check_look(),
          ...at,
        });
    }
  });
  const ours = today ? oursOn(doc) : 0;
  if (ours)
    checks.push({
      key: 'ours',
      text:
        ours === 1
          ? m.portal_maker_check_ours_one()
          : m.portal_maker_check_ours({ count: ours }),
      step: 'page',
      act: m.portal_maker_check_look(),
    });
  return [...checks, ...miscounted(doc)];
}
