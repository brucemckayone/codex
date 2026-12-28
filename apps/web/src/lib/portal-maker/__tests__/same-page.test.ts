/**
 * A visitor's page, made from an old page as it is today and from the document
 * the maker makes of it. The two must be the same, but for the creator's own
 * titles over the parts and their order, which Publish says first.
 */
import type { OldPortalPage, PageSection } from '@codex/shared-types';
import { coverEngravingAt } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { DEFINITIONS } from '$lib/page-builder/kit/model/catalog';
import { upgradePage } from '$lib/page-builder/kit/model/upgrade';
import {
  deriveOfferPathsForPage,
  tierPathId,
} from '$lib/page-builder/offer-paths';
import { type SalesInput, salesPageOf } from '$lib/portals/sales/chapters';
import { portalDocumentOf } from '$lib/portals/sales/document';
import { documentOfOldPage } from '$lib/server/portal-maker/old-page';
import { type Around, salesInputOf, TODAY } from '../visitor';

const PICTURE = 'https://p.test/';
/** The same choices on every run: which page fails is the same one next time. */
function dice(seed: number) {
  let at = seed * 2654435761;
  const next = () => {
    at = (at + 0x6d2b79f5) | 0;
    let t = Math.imul(at ^ (at >>> 15), 1 | at);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    chance: (p: number) => next() < p,
    pick: <T>(from: readonly T[]): T =>
      from[Math.floor(next() * from.length)] as T,
    count: (most: number) => Math.floor(next() * (most + 1)),
  };
}
const LINES = [
  'You wake at four.',
  'Nobody knows what it is like, and you have stopped trying to say.',
  'It began by the sea. '.repeat(14).trim(),
  'One line\nand another below it.',
  'Short',
];
const KINDS = [
  'hero',
  'problem',
  'transformation',
  'curriculum',
  'benefits',
  'preview',
  'instructor',
  'testimonials',
  'faq',
  'pricing',
  'text',
  'cta',
] as const;

const TIER = {
  id: '7d0f1f0e-0000-4000-8000-00000000000a',
  name: 'Circle',
  monthly: 1800,
  yearly: 18000,
  hidden: false,
};
/** Every way the checkout can have, whether this portal sells it or not. */
const WAYS = [
  'purchase',
  'subscription-monthly',
  'subscription-annual',
  tierPathId(TIER.id),
];

function anyPage(seed: number): OldPortalPage {
  const { chance, pick, count } = dice(seed);
  const title = pick(['Bone deep', 'Salt', 'The Descent']);
  const sections = [...KINDS, ...KINDS.filter(() => chance(0.1))]
    .filter(() => chance(0.75))
    .sort(() => (chance(0.3) ? 1 : -1))
    .map((type, i) => {
      const definition = DEFINITIONS[type];
      const starter = definition.starter({
        courseTitle: title,
        courseLede: null,
      }) as Record<string, unknown>;
      const props: Record<string, unknown> = chance(0.4) ? { ...starter } : {};
      for (const {
        key,
        control,
        maxItems,
        itemFields,
        options,
      } of definition.fields) {
        if (chance(0.5)) continue;
        if (control === 'text' || control === 'textarea')
          props[key] = pick(
            LINES.filter((l) => control === 'textarea' || !l.includes('\n'))
          );
        else if (control === 'list')
          props[key] = Array.from({ length: count(maxItems ?? 6) }, () =>
            pick(LINES)
          );
        else if (control === 'select') props[key] = pick(options ?? [])?.value;
        else if (key === 'offers')
          props[key] = Array.from({ length: count(6) }, () => ({
            id: pick(WAYS),
            ...(chance(0.7)
              ? { name: pick(['All of it', 'Walk with me']) }
              : {}),
            ...(chance(0.5)
              ? { blurb: pick(['Begin tonight.', 'Short']) }
              : {}),
            ...(chance(0.5)
              ? { bullets: Array.from({ length: count(6) }, () => pick(LINES)) }
              : {}),
            ...(chance(0.3) ? { best: true } : {}),
          }));
        else if (control === 'items')
          props[key] = Array.from({ length: count(4) }, () =>
            Object.fromEntries(
              (itemFields ?? [])
                .filter((f) => f.control === 'text' || f.control === 'textarea')
                .filter(() => chance(0.8))
                .map((f) => [f.key, pick(LINES)])
            )
          );
      }
      return {
        id: `${type}-${i}`,
        type,
        enabled: chance(0.8),
        props,
      } as PageSection;
    });
  const maybe = <T>(value: T, p = 0.5) => (chance(p) ? value : null);
  const monthly = maybe(1200);
  return {
    wasPublic: true,
    title,
    sections,
    design: {
      style: 'bold',
      ...(chance(0.3) ? { lettered: true } : {}),
    } as unknown as OldPortalPage['design'],
    seo: null,
    kicker: maybe('For the tired'),
    lede: maybe('Ten nights by the river, and what they leave behind them.'),
    guide: {
      name: chance(0.5) ? 'Course guide' : '',
      bio: maybe('Long ago.'),
      quote: maybe('Come.'),
      picture: null,
    },
    voices: Array.from({ length: count(2) }, (_, i) => ({
      quote: `“Voice ${i}”`,
      name: `N${i}`,
      context: maybe('nurse'),
    })),
    cover: maybe({
      key: 'c/800x600-0f0f0f0f',
      w: 800,
      h: 600,
      drawn: maybe('ink1-0f0f0f0f'),
    }),
    firstPicture: maybe({ key: 'f/800x600-0f0f0f0f', w: 800, h: 600 }, 0.3),
    intro: maybe('film', 0.3),
    clip: maybe('clip', 0.3),
    reel: maybe('reel', 0.5),
    stages: Array.from({ length: count(8) }, (_, i) => ({
      id: `s${i}`,
      name: chance(0.8) ? `Stage ${i}` : '',
      gloss: chance(0.5) ? 'A gloss' : '',
      about: chance(0.3) ? pick(LINES) : '',
      picture: null,
      practices: Array.from({ length: count(3) }, (_, k) => ({
        content: `p${k}`,
        tryIt: false,
      })),
    })),
    price: {
      once: maybe(4900),
      monthly,
      yearly: monthly && 12000,
      memberships: chance(0.5) ? [TIER.id] : [],
    },
  };
}

const at = (picture: { key: string } | null, size: string) =>
  picture ? `${PICTURE}${picture.key}/${size}.webp` : null;
const around = (old: OldPortalPage): Around => ({
  id: 'c',
  orgId: 'o',
  orgName: 'MARROW',
  memberships: [TIER],
  pictures: Object.fromEntries(
    [old.cover, old.firstPicture].flatMap((p) =>
      p
        ? [[p.key, `${PICTURE}${p.key}/${p === old.cover ? 'md' : 'lg'}.webp`]]
        : []
    )
  ),
  pieces: Object.fromEntries(
    [0, 1, 2].map((k) => [
      `p${k}`,
      {
        title: `Piece ${k}`,
        kind: 'audio' as const,
        minutes: k ? 4 : null,
        picture: null,
        published: true,
        leavesLibrary: false,
        portalsOnly: false,
        gone: false,
        left: false,
      },
    ])
  ),
});

/** What the page's own load gives it today. */
function asItIs(old: OldPortalPage): SalesInput {
  const { design, sections } = upgradePage(old);
  const beside = around(old);
  const cover = at(old.cover, 'md');
  return {
    sections,
    course: {
      title: old.title,
      lede: old.lede,
      kicker: old.kicker,
      heroImageUrl: at(old.firstPicture, 'lg'),
      coverImageUrl: cover,
      coverEngraving: coverEngravingAt(cover, old.cover?.drawn),
      filmsAttached: { intro: !!old.intro, hero: !!old.clip, reel: !!old.reel },
    },
    stages: old.stages.map((stage, sortOrder) => ({
      id: stage.id,
      name: stage.name,
      gloss: stage.gloss || null,
      about: stage.about || null,
      pictureUrl: null,
      sortOrder,
      practices: stage.practices.map(({ content }, k) => {
        const piece = beside.pieces[content];
        return {
          contentId: content,
          slug: null,
          title: piece?.title ?? '',
          contentType: 'audio' as const,
          sortOrder: k,
          durationSeconds: piece?.minutes ? piece.minutes * 60 : null,
          thumbnailUrl: null,
        };
      }),
    })),
    testimonials: old.voices.map((v, i) => ({
      id: `${i}`,
      quote: v.quote,
      authorName: v.name,
      authorContext: v.context,
      sortOrder: i,
    })),
    offer: salesInputOf(documentOfOldPage(old, false).doc, beside, {
      page: TODAY,
    }).offer,
    orgName: 'MARROW',
    lettered: design.lettered === true,
  };
}

/** Where two answers differ, by path, with what each says. */
function differs(a: unknown, b: unknown, path = ''): string[] {
  if (Object.is(a, b)) return [];
  if (typeof a === 'string' && typeof b === 'string' && a.trim() === b.trim())
    return [];
  if (typeof a === 'object' && typeof b === 'object' && a && b)
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) =>
      // Its place among what was written there, which is no word on the page.
      k === 'at'
        ? []
        : differs(
            (a as Record<string, unknown>)[k],
            (b as Record<string, unknown>)[k],
            `${path}.${k}`
          )
    );
  return [
    `${path.replace(/\d+/g, 'n')} | then ${JSON.stringify(a)?.slice(0, 110)} | now ${JSON.stringify(b)?.slice(0, 110)}`,
  ];
}
/** One line for each kind of difference, how often, and one of them. */
function sorted(all: [number, string[]][]): string {
  const kinds = new Map<string, { n: number; one: string }>();
  for (const [seed, list] of all)
    for (const line of list) {
      const kind = line.split(' | ')[0] as string;
      const known = kinds.get(kind);
      if (known) known.n += 1;
      else kinds.set(kind, { n: 1, one: `#${seed} ${line}` });
    }
  return [...kinds]
    .sort((x, y) => y[1].n - x[1].n)
    .map(([, { n, one }]) => `DIFF ${n} x ${one}`)
    .join('\n');
}

const PAGES = Array.from({ length: 300 }, (_, i) => i + 1);

/** The parts of today's page, without the creator's titles over them. */
function plain(input: SalesInput) {
  const { chapters, lead } = salesPageOf(input);
  const out: Record<string, unknown> = { lead };
  for (const chapter of chapters) {
    const {
      sectionId: _s,
      arc: _a,
      name: _n,
      ...rest
    } = chapter as unknown as Record<string, unknown> & { kind: string };
    const kept: Record<string, unknown> = { ...rest };
    if (chapter.kind !== 'film') delete kept.eyebrow;
    // Their place is among the old words (`PortalDoc.oldWords`).
    if (['turn', 'feel'].includes(chapter.kind)) {
      delete kept.heading;
      delete kept.body;
    }
    if (['reel', 'proof', 'faq'].includes(chapter.kind)) {
      delete kept.heading;
      delete kept.caption;
    }
    // "Next" names the chapter that follows, whose order was theirs.
    if (chapter.kind === 'film') delete kept.next;
    // Nothing but a title or a text of theirs: both are old words now.
    if (chapter.kind === 'turn' && chapter.rows.length === 0) continue;
    if (chapter.kind === 'feel' && chapter.items.length === 0) continue;
    // The clip is the film it opens with.
    if (chapter.kind === 'film') kept.film = !!chapter.film;
    out[chapter.kind === 'stage' ? chapter.id : chapter.kind] = kept;
  }
  return out;
}

describe('a page made of the document', () => {
  it('is today’s page as visitors have it', () => {
    const wrong: [number, string[]][] = [];
    for (const seed of PAGES) {
      const old = anyPage(seed);
      const { doc } = documentOfOldPage(old, false);
      const now = plain(asItIs(old));
      const then = plain(salesInputOf(doc, around(old), { page: TODAY }));
      const list = differs(then, now);
      if (list.length) wrong.push([seed, list]);
    }
    expect(sorted(wrong)).toBe('');
  });

  it('is the drawn page as visitors have it', () => {
    const wrong: [number, string[]][] = [];
    for (const seed of PAGES) {
      const old = anyPage(seed);
      const { doc } = documentOfOldPage(old, true);
      const now = portalDocumentOf(asItIs(old));
      const then = portalDocumentOf(
        salesInputOf(doc, around(old), { page: 'touch' })
      );
      // The clip plays as the film does.
      const list = differs(
        { ...then, film: !!then.film },
        { ...now, film: !!now.film }
      );
      if (list.length) wrong.push([seed, list]);
    }
    expect(sorted(wrong)).toBe('');
  });

  it('says of each item where it stands in the document', () => {
    let held = 0;
    for (const seed of PAGES) {
      const old = anyPage(seed);
      const { doc } = documentOfOldPage(old, true);
      // Somebody has just added one here and there, and written nothing in it.
      const { count } = dice(seed);
      const somewhere = (all: unknown[]) => count(all.length);
      doc.after.splice(somewhere(doc.after), 0, '');
      doc.voices.splice(somewhere(doc.voices), 0, { text: '', by: '' });
      doc.faq.splice(somewhere(doc.faq), 0, { question: '', answer: '' });
      const { after, voices, faq } = portalDocumentOf(
        salesInputOf(doc, around(old), { page: 'touch' })
      );
      const said = [
        ...after.map(({ text, at: n }) => [text, doc.after[n]]),
        ...voices.map(({ text, at: n }) => [text, doc.voices[n]?.text]),
        ...faq.map(({ q, at: n }) => [q, doc.faq[n]?.question]),
        ...faq.map(({ a, at: n }) => [a, doc.faq[n]?.answer]),
      ];
      for (const [shown, written] of said)
        expect([seed, shown?.trim()]).toEqual([seed, written?.trim()]);
      held += voices.some(({ at: n }, i) => n !== i) ? 1 : 0;
      held += faq.some(({ at: n }, i) => n !== i) ? 1 : 0;
    }
    // Often enough it was put before one that is shown.
    expect(held).toBeGreaterThan(50);
  });

  it('is the checkout as visitors have it', () => {
    const wrong: [number, string[]][] = [];
    const ways = ({ offer, course, sections }: SalesInput) =>
      deriveOfferPathsForPage(offer, course, sections as PageSection[]);
    let said = 0;
    for (const seed of PAGES) {
      const old = anyPage(seed);
      const { doc } = documentOfOldPage(old, false);
      const now = ways(asItIs(old));
      const then = ways(salesInputOf(doc, around(old), { page: TODAY }));
      said += now.filter(({ name }) => name === 'Walk with me').length;
      const list = differs(then, now);
      if (list.length) wrong.push([seed, list]);
    }
    expect(sorted(wrong)).toBe('');
    // Not two pages that both say nothing.
    expect(said).toBeGreaterThan(20);
  });
});
