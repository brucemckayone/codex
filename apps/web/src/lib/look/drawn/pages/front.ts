/**
 * What stands on the drawn front page, from the data today's page has. Plain
 * choices, tested alone; `Front.svelte` only draws them.
 *
 * NO NUMBER IS SAID THAT WAS NOT READ. The page is sent the newest pieces and
 * portals and not all of them, so in a larger space "how many are free" and
 * "the lowest price" are not known here. What is not known is left out, and
 * the sentence round it with it.
 */
import type { StoredFront } from '@codex/validation/pure';
import { enoughToCount } from '$lib/front/enough';
import type {
  FrontPortalRow,
  PersonRow,
  TopicRow,
} from '$lib/front/front-data';
import { personOf, portalOf } from '$lib/front/front-data';
import type {
  FrontCatalogue,
  FrontCounts,
  FrontPerson,
  FrontPiece,
  FrontPortal,
} from '$lib/front/front-model';
import { flagshipOf, offerCounts } from '$lib/front/front-model';
import type { FrontPage, FrontRead } from '$lib/front/front-page';
import { formatPriceSaid } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { wordsOf } from '../people/person';
import { isQuiet, quietLast } from '../quiet';
import {
  type Counted,
  capital,
  countOf,
  countPractices,
  countStages,
  whatIs,
} from '../say';

/** How many of each the load reads (`lib/server/front.ts`): as many as this may be more. */
const PIECES_READ = 50;
const PORTALS_READ = 12;
const NEEDS = 6;

/** "films, recordings and reads". */
const list = (words: readonly string[]): string =>
  new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(words);

// ── What is known ─────────────────────────────────────────────────────────

/**
 * The space's own totals were read, or every piece was. Totals that were not
 * read come as those of the pieces sent, with nobody in the space: nobody
 * makes no pieces, so that is how it shows.
 */
export const countsKnown = (counts: FrontCounts): boolean =>
  counts.pieces > 0 && (counts.people > 0 || counts.pieces < PIECES_READ);

/** Every piece was read, so what is counted among them is the space's own number. */
const allRead = (counts: FrontCounts): boolean =>
  countsKnown(counts) && counts.pieces <= PIECES_READ;

/** How many open on joining; null when it is not known, or there is none. */
export function openOnJoining(
  counts: FrontCounts,
  catalogue: FrontCatalogue
): number | null {
  return allRead(counts) && catalogue.joinCount > 0
    ? catalogue.joinCount
    : null;
}

// ── The first screen ──────────────────────────────────────────────────────

function kindsOf(counts: FrontCounts, portals: boolean): string[] {
  return [
    ...(counts.films > 0 ? [m.drawn_front_films()] : []),
    ...(counts.recordings > 0 ? [m.drawn_front_recordings()] : []),
    ...(counts.essays > 0 ? [m.drawn_front_reads()] : []),
    ...(portals ? [m.drawn_front_portals()] : []),
  ];
}

/** The two lines under the name: theirs where they wrote them. */
export function linesUnderName(
  settings: Pick<StoredFront, 'say' | 'line'>,
  counts: FrontCounts,
  portals: number,
  people: readonly FrontPerson[] | null
): { line: string; what: string } {
  const say = settings.say?.trim();
  const own = settings.line?.trim();
  const line = say || own || m.drawn_front_line();
  if (say && own) return { line, what: own };
  const kinds = kindsOf(counts, portals > 0);
  if (!kinds.length) return { line, what: '' };
  const words = capital(list(kinds));
  const name = people?.length === 1 ? people[0]?.name : '';
  return {
    line,
    what: name
      ? m.drawn_front_what_with({ kinds: words, name })
      : m.drawn_front_what({ kinds: words }),
  };
}

// ── What there is ─────────────────────────────────────────────────────────

/** "29 films, recordings and reads, and four portals that go deeper." */
export function howMuch(counts: FrontCounts, portals: number): string {
  // Too few to count, or a number not read: only what they are for.
  if (!countsKnown(counts) || !enoughToCount(counts.pieces)) return '';
  const said = {
    count: String(counts.pieces),
    kinds: list(kindsOf(counts, false)),
  };
  if (portals === 0 || portals >= PORTALS_READ)
    return m.drawn_front_alive_pieces(said);
  return portals === 1
    ? m.drawn_front_alive_deeper_one(said)
    : m.drawn_front_alive_deeper({
        ...said,
        portals: countOf('portal', portals),
      });
}

export interface Need {
  key: string;
  /** What it is for: "To settle". */
  head: string;
  /** Where that is: the topic's name, or how many there are. */
  name: string | null;
  href: string;
}

/** The prototype's few words for MARROW's own topics, until their creator writes some. */
const FOR: Readonly<Record<string, () => string>> = {
  breathwork: m.drawn_front_need_breathwork,
  somatics: m.drawn_front_need_somatics,
  healing: m.drawn_front_need_healing,
  'sound-vibration': m.drawn_front_need_sound,
  ceremony: m.drawn_front_need_ceremony,
  'ancestral-medicine': m.drawn_front_need_ancestral,
};

/**
 * The ways in, by what somebody needs: the topics that hold something, in the
 * creator's order. With fewer than two, or with the topics not read, the
 * kinds of thing there are, as today's page has it. `more`: how many topics
 * there are when not all are shown.
 */
export function needsOf(
  topics: readonly TopicRow[] | null,
  counts: FrontCounts
): { needs: Need[]; more: number | null } {
  const live = (topics ?? []).filter((topic) => (topic.contentCount ?? 0) > 0);
  if (live.length > 1) {
    return {
      needs: live.slice(0, NEEDS).map((topic) => {
        const head = topic.leadIn?.trim() || FOR[topic.slug]?.();
        return {
          key: topic.id,
          head: head || topic.name,
          name: head ? topic.name : null,
          href: `/explore?category=${encodeURIComponent(topic.slug)}`,
        };
      }),
      more: live.length > NEEDS ? live.length : null,
    };
  }
  const kinds: [Counted, number, string, string][] = [
    ['video', counts.films, m.drawn_front_need_watch(), '/explore?type=video'],
    [
      'audio',
      counts.recordings,
      m.drawn_front_need_sound(),
      '/explore?type=audio',
    ],
    [
      'written',
      counts.essays,
      m.drawn_front_need_read(),
      '/explore?type=written',
    ],
    ['portal', counts.portals, m.drawn_front_need_deeper(), '/explore#portals'],
  ];
  const known = countsKnown(counts);
  return {
    needs: kinds
      .filter(([, count]) => count > 0)
      .map(([what, count, head, href]) => ({
        key: what,
        head,
        name: known ? capital(countOf(what, count)) : null,
        href,
      })),
    more: null,
  };
}

/**
 * One to try and two beside it. A film with thirty seconds to play is asked
 * for first, then any film, then whatever has a picture; one of the five in
 * `quiet.ts` never stands large.
 */
export function toTry(pieces: readonly FrontPiece[]): {
  lead: FrontPiece | null;
  beside: FrontPiece[];
} {
  const shown = pieces.filter((piece) => piece.image && !isQuiet(piece));
  const lead =
    shown.find((piece) => piece.kind === 'video' && piece.preview) ??
    shown.find((piece) => piece.kind === 'video') ??
    shown.find((piece) => piece.preview) ??
    shown[0] ??
    null;
  return {
    lead,
    beside: lead
      ? quietLast(pieces.filter((piece) => piece.id !== lead.id)).slice(0, 2)
      : [],
  };
}

/** "Film, 20 min. Free once you join." Every piece the page is sent opens on joining. */
export const aboutPiece = (piece: FrontPiece): string =>
  `${whatIs(piece.kind, piece.seconds)}. ${m.drawn_how_join()}.`;

// ── Whose it is ───────────────────────────────────────────────────────────

export interface Carrier {
  person: FrontPerson;
  /** What they do, in a sentence. */
  say: string;
  /** Their words to whoever comes, as they wrote them. */
  note: string[];
  /** Else the rest of what they say of themselves. */
  about: string;
  /** The others who make things here. */
  others: FrontPerson[];
}

/** Who carries the space; null when nobody is to be shown. */
export function carrierOf(
  people: readonly FrontPerson[],
  settings: Pick<StoredFront, 'off' | 'note'>
): Carrier | null {
  const [person, ...others] = people;
  if (!person || settings.off?.includes('who')) return null;
  const note = (settings.note ?? []).map((part) => part.trim()).filter(Boolean);
  const { say, about } = wordsOf(person.bio);
  return {
    person,
    say,
    note,
    about: note.length ? '' : about,
    others,
  };
}

// ── The portals ───────────────────────────────────────────────────────────

export interface ShownPortal {
  portal: FrontPortal;
  row: FrontPortalRow;
  /** "Three stages, four practices. With membership." */
  say: string;
}

function portalSays(portal: FrontPortal, plans: boolean): string {
  const holds =
    portal.stages > 0 && portal.practices > 0
      ? capital(
          m.drawn_front_holds({
            stages: countStages(portal.stages),
            practices: countPractices(portal.practices),
          })
        )
      : '';
  const how =
    portal.priceCents != null
      ? `${m.drawn_how_keep({ price: formatPriceSaid(portal.priceCents) })}.`
      : plans && portal.onPlan
        ? `${m.drawn_how_member()}.`
        : '';
  return [holds, how].filter(Boolean).join(' ');
}

/** One whole, three more beside it, and how many there are when that is not all. */
export function portalsOf(
  rows: readonly FrontPortalRow[],
  plans: boolean
): { flag: ShownPortal | null; others: ShownPortal[]; all: number | null } {
  const shown = rows.map((row) => {
    const portal = portalOf(row);
    return { portal, row, say: portalSays(portal, plans) };
  });
  const first = flagshipOf(shown.map(({ portal }) => portal));
  const flag = shown.find(({ portal }) => portal.id === first?.id) ?? null;
  const others = shown.filter((one) => one !== flag);
  return {
    flag,
    others: others.slice(0, 3),
    all: others.length > 3 ? rows.length : null,
  };
}

// ── How to come in ────────────────────────────────────────────────────────

export interface WaysIn {
  free: string;
  /** Something is sold by itself: from what, when that is known. */
  keep: string | null;
  /** There is a membership: what it costs, when that was read. */
  stay: string | null;
}

/** `tiers`: null when they were not read, none when there is no membership. */
export function waysIn(
  { input }: Pick<FrontPage, 'input'>,
  tiers: readonly unknown[] | null
): WaysIn {
  const { counts, catalogue, portals, plans } = input;
  const open = openOnJoining(counts, catalogue);
  const { cheapest } = offerCounts(catalogue, portals, plans);
  const lowest =
    cheapest !== null && allRead(counts) && portals.length < PORTALS_READ;
  return {
    free:
      open === null
        ? m.drawn_front_free_say_some()
        : open === 1
          ? m.drawn_front_free_say_one()
          : m.drawn_front_free_say({ count: String(open) }),
    keep:
      cheapest === null
        ? null
        : lowest
          ? m.drawn_front_keep_from({ price: formatPriceSaid(cheapest) })
          : m.drawn_front_keep_head(),
    stay: plans
      ? m.membership_price_month({
          price: formatPriceSaid(plans.monthlyCents),
        })
      : tiers === null
        ? m.membership_title_none()
        : null,
  };
}

/** Under Begin: what there is to pay, and what opens. */
export function beginSays(open: number | null): string {
  if (open === null) return m.drawn_front_open_some();
  return open === 1
    ? m.drawn_front_open_one()
    : m.drawn_front_open({ count: String(open) });
}

/** The last lines: what people have said of it, given with permission; else ours. */
export function lastLines(
  settings: Pick<StoredFront, 'off' | 'quotes'>
): { text: string; by: string | null }[] {
  const said = settings.off?.includes('proof') ? [] : (settings.quotes ?? []);
  if (said.length)
    return said.slice(0, 3).map(({ text, by }) => ({ text, by }));
  return [m.drawn_front_made_ground(), m.drawn_front_made_breath()].map(
    (text) => ({ text, by: null })
  );
}

/** Everything on the page, decided. `topics` and `people` are null when they were not read. */
export function drawnFront(
  front: FrontPage,
  reads: {
    topics: readonly TopicRow[] | null;
    people: readonly PersonRow[] | null;
    tiers: readonly unknown[] | null;
    /** The others that failed: an empty list alone does not say it. */
    failed: readonly FrontRead[];
  }
) {
  const { settings, counts, catalogue, pieces, plans } = front.input;
  const people = reads.people?.map(personOf) ?? null;
  const portals = portalsOf(front.portalRows, plans !== null);
  const needs = needsOf(reads.topics, counts);
  return {
    ...linesUnderName(settings, counts, front.portalRows.length, people),
    howMuch: howMuch(counts, front.portalRows.length),
    ...needs,
    ...toTry(pieces),
    /** With no needs either, it is said there, once. */
    piecesLost: reads.failed.includes('catalogue') && needs.needs.length > 0,
    carrier: people && carrierOf(people, settings),
    /** Not read, and wanted: it is said. */
    carrierLost: people === null && !settings.off?.includes('who'),
    portals: { ...portals, lost: reads.failed.includes('portals') },
    ways: waysIn(front, reads.tiers),
    last: lastLines(settings),
    begin: beginSays(openOnJoining(counts, catalogue)),
  };
}

export type DrawnFront = ReturnType<typeof drawnFront>;
