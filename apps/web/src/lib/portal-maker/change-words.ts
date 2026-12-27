/**
 * What was changed, said: what visitors have now, what they will have, and what
 * that means for people who are inside already.
 *
 * Of a list only the difference is said. Two lists of twelve practices leave it
 * to the reader to find the one that went; and one that went to another stage
 * is said to be there, so it never looks lost.
 */
import type {
  PortalDoc,
  PortalDocStage,
  PortalFilmNamed,
  PortalInside,
  PortalMembership,
  PortalPieceNamed,
} from '@codex/shared-types';
import { TODAY_PAGE } from '@codex/validation/pure';
import { joinNames } from '$lib/components/studio/plan-picker/select-from-tier';
import { romanOf } from '$lib/for-you/portal-path';
import { formatCleanPrice } from '$lib/page-builder/offer-paths';
import * as m from '$paraglide/messages';
import { type PortalChange, sharedWays } from './changes';
import { answerOf, cardOf, questionOf } from './page-cards';
import { partName } from './page-list';
import { askOf, wordsOf } from './page-words';
import { stageAt, stageWith } from './path';
import { stageName } from './path-moves';

export interface SaidChange {
  title: string;
  /** As visitors have it. None: there was nothing, or it is said in `now`. */
  was: string[];
  now: string[];
  /** What it means for people inside. '' when it means nothing to them. */
  note: string;
}

export interface Known {
  pieces: Readonly<Record<string, PortalPieceNamed>>;
  films: Readonly<Record<string, PortalFilmNamed>>;
  memberships: readonly PortalMembership[];
  inside: PortalInside;
  /** How many hear of a new monthly price. */
  paying: number;
  /** The page that draws a document. */
  page: (doc: PortalDoc) => string;
}

/** A picture that a publish takes off the page. */
const pictureNote = (before: { key: string } | null | undefined): string =>
  before ? m.portal_maker_change_note_picture() : '';

const nothing = () => [m.portal_maker_change_nothing()];
const orNothing = (lines: string[]) => (lines.length ? lines : nothing());
const lines = (...all: (string | undefined)[]) =>
  all.flatMap((one) => (one?.trim() ? [one.trim()] : []));

/** What only the one has, and what only the other. */
function differ(before: string[], after: string[]) {
  const was = before.filter((one) => !after.includes(one));
  const now = after.filter((one) => !before.includes(one));
  if (!was.length && !now.length)
    return { was: [], now: [m.portal_maker_change_order_only()] };
  return { was, now: now.length ? now : nothing() };
}

function countNote(
  count: number,
  one: () => string,
  many: (inputs: { count: number }) => string
): string {
  if (count < 1) return '';
  return count === 1 ? one() : many({ count });
}

/** An answer to what a page asks, as somebody would say it. */
function answerSaid(
  doc: PortalDoc,
  uses: string,
  key: string,
  films: Known['films']
): string[] {
  const card = cardOf(uses);
  const question = questionOf(card, key);
  if (!question) return [];
  const value: unknown = answerOf(doc, card, question);
  if (question.kind === 'switch')
    return [value ? m.portal_maker_change_on() : m.portal_maker_change_off()];
  if (question.kind === 'choice')
    return lines(askOf(card, key).options?.[String(value)]?.());
  if (question.kind === 'film')
    return value
      ? [films[String(value)]?.title ?? m.portal_maker_change_film_new()]
      : [];
  if (Array.isArray(value))
    return value.flatMap((row) =>
      typeof row === 'string'
        ? lines(row)
        : lines(Object.values(row as object).join('. '))
    );
  return typeof value === 'string' ? lines(value) : [];
}

function saidOfStage(
  id: string,
  what: string,
  live: PortalDoc,
  draft: PortalDoc,
  known: Known
): SaidChange {
  const nameIn = (doc: PortalDoc, stage: PortalDocStage | undefined) =>
    stage ? stageName(stage, stageAt(doc, stage.id)) : '';
  const [old, stage] = [live, draft].map((doc) => doc.stages[stageAt(doc, id)]);
  const name = nameIn(draft, stage) || nameIn(live, old);
  const inside = Object.values(known.inside).some((count) => count > 0);
  const note = (...all: string[]) =>
    inside ? all.filter(Boolean).join(' ') : '';
  const titleOf = (content: string) =>
    known.pieces[content]?.title || m.portal_maker_change_piece_gone();
  const titles = (one: PortalDocStage | undefined) =>
    (one?.practices ?? []).map(({ content }) => titleOf(content));

  switch (what) {
    case 'new':
      return {
        title: m.portal_maker_change_stage_new({ name }),
        was: [],
        now: stage?.practices.length
          ? titles(stage)
          : [m.portal_maker_change_stage_empty()],
        note: note(m.portal_maker_change_note_stage_new()),
      };
    case 'gone':
      return {
        title: m.portal_maker_change_stage_gone({ name }),
        was: titles(old),
        now: [],
        note: note(
          old?.practices.length ? m.portal_maker_change_note_stage_gone() : ''
        ),
      };
    case 'name':
      return {
        title: m.portal_maker_change_stage_name({
          n: romanOf(stageAt(draft, id) + 1),
        }),
        was: orNothing(lines(old?.name)),
        now: orNothing(lines(stage?.name)),
        note: '',
      };
    case 'gloss':
    case 'about':
      return {
        title:
          what === 'gloss'
            ? m.portal_maker_change_stage_gloss({ name })
            : m.portal_maker_change_stage_about({ name }),
        was: orNothing(lines(old?.[what])),
        now: orNothing(lines(stage?.[what])),
        note: '',
      };
    case 'picture':
      return {
        title: m.portal_maker_change_stage_picture({ name }),
        was: [
          old?.picture
            ? m.portal_maker_change_cover_old()
            : m.portal_maker_change_cover_none(),
        ],
        now: [
          stage?.picture
            ? m.portal_maker_change_cover_new()
            : m.portal_maker_change_cover_none(),
        ],
        note: pictureNote(old?.picture),
      };
    case 'practices': {
      const has = (one: PortalDocStage | undefined, content: string) =>
        !!one?.practices.some((p) => p.content === content);
      const out = (old?.practices ?? []).filter((p) => !has(stage, p.content));
      const put = (stage?.practices ?? []).filter((p) => !has(old, p.content));
      const went = ({ content }: { content: string }) =>
        stageWith(draft, content);
      const came = ({ content }: { content: string }) =>
        stageWith(live, content);
      return {
        title: m.portal_maker_change_stage_practices({ name }),
        was: out.map((p) => {
          const to = went(p);
          const title = titleOf(p.content);
          return to
            ? m.portal_maker_change_moved_to({
                title,
                stage: nameIn(draft, to),
              })
            : title;
        }),
        now: put.map((p) => {
          const from = came(p);
          const title = titleOf(p.content);
          return from
            ? m.portal_maker_change_moved_from({
                title,
                stage: nameIn(live, from),
              })
            : title;
        }),
        note: note(
          put.some((p) => !came(p)) ? m.portal_maker_change_note_put_in() : '',
          out.some((p) => !went(p))
            ? m.portal_maker_change_note_taken_out()
            : ''
        ),
      };
    }
    case 'order':
      return {
        title: m.portal_maker_change_stage_order({ name }),
        was: [titles(old).join(', ')],
        now: [titles(stage).join(', ')],
        note: '',
      };
    default: {
      const tried = (one: PortalDocStage | undefined) =>
        (one?.practices ?? []).flatMap((p) =>
          p.tryIt ? [titleOf(p.content)] : []
        );
      return {
        title: m.portal_maker_change_stage_try({ name }),
        ...differ(tried(old), tried(stage)),
        note: '',
      };
    }
  }
}

const monthlySaid = ({ monthly, yearly }: PortalDoc['price']): string[] =>
  monthly === null || yearly === null
    ? [m.portal_maker_change_not_sold()]
    : [
        m.portal_maker_change_monthly_said({
          monthly: formatCleanPrice(monthly),
          yearly: formatCleanPrice(yearly),
        }),
      ];

function saidOfPrice(
  what: string,
  live: PortalDoc,
  draft: PortalDoc,
  { memberships, inside, paying }: Known
): SaidChange | null {
  const nameOf = (id: string) =>
    memberships.find((one) => one.id === id)?.name ??
    m.portal_maker_change_membership_gone();
  const wayName = (id: string): string =>
    id === 'purchase'
      ? m.portal_maker_price_once()
      : id.startsWith('tier:')
        ? nameOf(id.slice('tier:'.length))
        : id === 'subscription-annual'
          ? m.portal_maker_change_way_yearly()
          : m.portal_maker_price_monthly();

  if (what === 'once') {
    const [was, now] = [live, draft].map(({ price }) => [
      price.once === null
        ? m.portal_maker_change_not_sold()
        : formatCleanPrice(price.once),
    ]);
    return {
      title: m.portal_maker_change_once(),
      was,
      now,
      note: [
        countNote(
          inside.bought,
          m.portal_maker_price_bought_one,
          m.portal_maker_price_bought
        ),
        // It is sent with each checkout, so one that is open has the old one.
        live.price.once === null ? '' : m.portal_maker_change_note_once(),
      ]
        .filter(Boolean)
        .join(' '),
    };
  }
  if (what === 'monthly')
    return {
      title: m.portal_maker_change_monthly(),
      was: monthlySaid(live.price),
      now: monthlySaid(draft.price),
      note:
        draft.price.monthly === null
          ? countNote(
              paying,
              m.portal_maker_price_paying_off_one,
              m.portal_maker_price_paying_off
            )
          : countNote(
              paying,
              m.portal_maker_price_paying_one,
              m.portal_maker_price_paying
            ),
    };
  if (what === 'memberships') {
    const [before, after] = [live, draft].map(({ price }) => price.memberships);
    const off = before.filter((id) => !after.includes(id)).map(nameOf);
    return {
      title: m.portal_maker_change_memberships(),
      ...differ(before.map(nameOf), after.map(nameOf)),
      // The one change that takes a portal away from somebody.
      note: off.length
        ? m.portal_maker_change_note_membership({ names: joinNames(off) })
        : '',
    };
  }
  if (what === 'payWords') {
    const ways = sharedWays(live, draft);
    const said = ({ payWords: { ways: words, best, note } }: PortalDoc) => [
      ...ways.flatMap((id) => {
        const { name = '', line = '', points = [] } = words[id] ?? {};
        return lines(name, line, ...points);
      }),
      ...(best && ways.includes(best)
        ? [m.portal_maker_change_best({ way: wayName(best) })]
        : []),
      ...lines(note),
    ];
    return {
      title: m.portal_maker_change_pay_words(),
      ...differ(said(live), said(draft)),
      note: '',
    };
  }
  return null;
}

/** One change, in words. */
export function sayChange(
  { what }: PortalChange,
  live: PortalDoc,
  draft: PortalDoc,
  known: Known
): SaidChange {
  const [kind, key = '', field = ''] = what.split(':');
  if (kind === 'stage') return saidOfStage(key, field, live, draft, known);
  if (kind === 'choice') {
    const uses = known.page(draft);
    const [was, now] = [live, draft].map((doc) =>
      answerSaid(doc, uses, key, known.films)
    );
    const list = was.length > 1 || now.length > 1;
    return {
      title: askOf(cardOf(uses), key)?.label() ?? '',
      ...(list
        ? differ(was, now)
        : { was: orNothing(was), now: orNothing(now) }),
      note: '',
    };
  }
  const price = saidOfPrice(what, live, draft, known);
  if (price) return price;

  const text = (title: string, of: (doc: PortalDoc) => string): SaidChange => ({
    title,
    was: orNothing(lines(of(live))),
    now: orNothing(lines(of(draft))),
    note: '',
  });
  const list = (
    title: string,
    of: (doc: PortalDoc) => string[]
  ): SaidChange => ({ title, ...differ(of(live), of(draft)), note: '' });

  switch (what) {
    case 'title':
      return text(m.portal_maker_about_name(), (doc) => doc.title);
    case 'line':
      return text(m.portal_maker_about_line(), (doc) => doc.line);
    case 'forYou':
      return text(m.portal_maker_page_for_you(), (doc) => doc.forYou);
    case 'needs':
      return text(m.portal_maker_page_needs(), (doc) => doc.needs);
    case 'after':
      return list(m.portal_maker_page_after(), (doc) => lines(...doc.after));
    case 'voices':
      return list(m.portal_maker_page_part_voices(), (doc) =>
        doc.voices.flatMap(({ text: said, by }) =>
          lines([said.trim(), by.trim()].filter(Boolean).join(', '))
        )
      );
    case 'faq':
      return list(m.portal_maker_page_part_faq(), (doc) =>
        doc.faq.flatMap(({ question, answer }) =>
          lines([question.trim(), answer.trim()].filter(Boolean).join(' '))
        )
      );
    case 'searchWords':
      return list(m.portal_maker_about_search(), ({ searchWords }) =>
        lines(searchWords.title, searchWords.line)
      );
    case 'guide': {
      const said = list(m.portal_maker_change_guide(), ({ guide }) =>
        lines(guide.name, guide.role, guide.words)
      );
      const [before, after] = [live, draft].map(({ guide }) => guide.picture);
      if (before?.key === after?.key) return said;
      const same = said.was.length === 0;
      return {
        ...said,
        was: [
          ...said.was,
          ...(before ? [m.portal_maker_change_photograph_old()] : []),
        ],
        now: [
          ...(same ? [] : said.now),
          after
            ? m.portal_maker_change_photograph_new()
            : m.portal_maker_change_photograph_none(),
        ],
        note: pictureNote(before),
      };
    }
    case 'film': {
      const said = ({ film }: PortalDoc) =>
        film
          ? (known.films[film]?.title ?? m.portal_maker_change_film_new())
          : m.portal_maker_change_film_none();
      return text(m.portal_maker_about_film(), said);
    }
    case 'cover': {
      const [before, after] = [live.cover, draft.cover];
      const title = m.portal_maker_about_cover();
      if (before?.key === after?.key)
        return {
          title,
          was: [],
          now: [
            before?.drawn === after?.drawn
              ? m.portal_maker_change_first_picture()
              : m.portal_maker_change_cover_drawn(),
          ],
          note: '',
        };
      return {
        title,
        was: [
          before
            ? m.portal_maker_change_cover_old()
            : m.portal_maker_change_cover_none(),
        ],
        now: [
          after
            ? m.portal_maker_change_cover_new()
            : m.portal_maker_change_cover_none(),
        ],
        note: pictureNote(before),
      };
    }
    case 'page':
      return text(m.portal_maker_change_page(), (doc) =>
        wordsOf(cardOf(known.page(doc) || TODAY_PAGE)).name()
      );
    case 'stages':
      return {
        title: m.portal_maker_change_stages(),
        was: [live.stages.map((one, i) => stageName(one, i)).join(', ')],
        now: [draft.stages.map((one, i) => stageName(one, i)).join(', ')],
        note: '',
      };
    default:
      return {
        title: m.portal_maker_change_off_parts(),
        was: [],
        now: [
          ...draft.off
            .filter((part) => !live.off.includes(part))
            .map((part) =>
              m.portal_maker_change_part_off({ part: partName(part) })
            ),
          ...live.off
            .filter((part) => !draft.off.includes(part))
            .map((part) =>
              m.portal_maker_change_part_on({ part: partName(part) })
            ),
        ],
        note: '',
      };
  }
}
