/**
 * What a creator sees beside the maker is what visitors get once it is
 * published. A few hundred made-up portals go both ways: straight to the page
 * beside them, and through the server's own filter and this shape to a
 * visitor's. The two say the same, on every page there is.
 */
import { asSeen } from '@codex/access';
import type { CourseSellPreview, PortalDoc } from '@codex/shared-types';
import { PORTAL_PAGES } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import type { JourneyCoursePage } from '$lib/page-builder';
import { upgradePage } from '$lib/page-builder/kit/model/upgrade';
import { deriveOfferPathsForPage } from '$lib/page-builder/offer-paths';
import { type SalesInput, salesPageOf } from '$lib/portals/sales/chapters';
import { portalDocumentOf } from '$lib/portals/sales/document';
import { drawnPageOf } from '$lib/portals/sales/drawn-pages';
import { busyPortals } from '../__fixtures__/busy-portal';
import { pageOf } from '../blank';
import { asPublished, filmsAsPublished } from '../published';
import { type Around, salesInputOf, TODAY } from '../visitor';

const DRAWN = {
  slug: 'of-blood-and-bones',
  brandFineTune: { tokenOverrides: JSON.stringify({ 'org-look': 'drawn' }) },
};
const PLAIN = { slug: 'studio-alpha' };
const picture = (key: string) =>
  `https://p.test/${key}/800x600-0f0f0f0f/md.webp`;
const MEMBERSHIP = {
  id: 't1',
  name: 'Circle',
  monthly: 1800,
  yearly: 18000,
  hidden: false,
};

function aroundOf(doc: PortalDoc): Around {
  const pictures = [doc.cover, doc.firstPicture, doc.guide.picture].concat(
    doc.stages.map((stage) => stage.picture)
  );
  const held = doc.stages.flatMap(({ practices }) => practices);
  return {
    id: 'c1',
    orgId: 'o1',
    orgName: 'MARROW',
    memberships: [MEMBERSHIP, { ...MEMBERSHIP, id: 't2', name: 'Elders' }],
    pictures: Object.fromEntries(
      pictures.flatMap((p) => (p ? [[p.key, picture(p.key)]] : []))
    ),
    pieces: Object.fromEntries(
      held.map(({ content }) => [
        content,
        {
          title: `Practice ${content}`,
          kind: 'audio' as const,
          minutes: 4,
          picture: null,
          published: true,
          leavesLibrary: false,
          portalsOnly: false,
          gone: false,
          left: false,
        },
      ])
    ),
  };
}

/** What the worker answers for it, with every old column still full. */
function answered(
  doc: PortalDoc,
  shown: SalesInput,
  draws: boolean
): JourneyCoursePage {
  return {
    page: {
      id: 'page',
      organizationId: 'o1',
      slug: 'quiet-water',
      title: doc.title,
      sections: [],
      design: { style: 'poster', world: 'depths', page: 'light' },
      seo: { title: doc.searchWords.title, description: doc.searchWords.line },
    },
    course: {
      ...shown.course,
      id: 'c1',
      slug: 'quiet-water',
      lede: doc.line || null,
      kicker: null,
      heroImageUrl: 'https://p.test/of-the-old-page/lg.webp',
      filmsAttached: {
        intro: !!doc.film,
        hero: true,
        reel: typeof doc.choices.today?.reel === 'string',
      },
    },
    stages: shown.stages,
    testimonials: [],
    maker: { doc: asSeen(doc, draws), pictures: aroundOf(doc).pictures },
  } as unknown as JourneyCoursePage;
}

/** As the public page's own script puts it together. */
function visited(answer: JourneyCoursePage, shown: SalesInput, org: object) {
  const page = asPublished(answer, org as never);
  const kit = upgradePage({
    design: page.page.design,
    sections: page.page.sections,
  });
  const input: SalesInput = {
    sections: kit.sections,
    course: page.course,
    stages: page.stages,
    testimonials: page.testimonials,
    needs: page.needs,
    offer: shown.offer,
    orgName: shown.orgName,
    hold: null,
    lettered: kit.design.lettered === true,
  };
  return { page, kit, input };
}

const OURS = 'A line of ours that nobody replaced';
/** With words in every part, some of them ours, and parts left off. */
const portals = (page: string | null): PortalDoc[] =>
  busyPortals().map(({ draft, seed }) => {
    const one = <T>(from: readonly T[], turn = 1): T =>
      from[Math.floor(seed / turn) % from.length] as T;
    return {
      ...draft,
      page,
      line: one([draft.line, OURS, 'Ten nights by the river']),
      forYou: one(['', 'You are tired.\nAnd nobody knows.', OURS], 3),
      needs: one(['', 'A blanket', OURS], 5),
      guide: one(
        [
          draft.guide,
          { name: 'Luz', role: 'Guide', words: 'Come.', picture: null },
          {
            name: 'Luz',
            role: OURS,
            words: 'It began by the sea. '.repeat(14).trim(),
            picture: { key: 'luz', w: 4, h: 5 },
          },
        ],
        7
      ),
      faq: one(
        [
          [],
          [
            { question: 'How long?', answer: 'Ten nights' },
            { question: OURS, answer: '' },
          ],
        ],
        11
      ),
      off: one([draft.off, ['why'], ['guide'], []], 13),
      film: one([null, 'film']),
      ours: [OURS],
    };
  });

describe('a published portal', () => {
  it.each(
    PORTAL_PAGES.filter(({ id }) => id !== TODAY).map(({ id }) => id)
  )('says what it said beside its creator: %s', (id) => {
    let said = 0;
    for (const doc of portals(id)) {
      const shown = salesInputOf(doc, aroundOf(doc), { page: id });
      const { input, kit } = visited(answered(doc, shown, true), shown, DRAWN);
      expect(portalDocumentOf(input)).toEqual(portalDocumentOf(shown));
      expect(drawnPageOf(kit.design)).toBe(id);
      expect(kit.design.world ?? '').toBe(doc.choices[id]?.world ?? '');
      said += 1;
    }
    expect(said).toBeGreaterThan(200);
  });

  it('says what it said beside its creator, on today’s page', () => {
    for (const doc of portals('touch')) {
      doc.choices.today = {
        over: 'For the tired',
        world: 'depths',
        lettered: true,
        reel: 'r1',
        signs: ['You wake at four'],
      };
      const shown = salesInputOf(doc, aroundOf(doc), { page: TODAY });
      const { input, kit } = visited(answered(doc, shown, false), shown, PLAIN);
      expect(salesPageOf(input)).toEqual(salesPageOf(shown));
      expect(kit.design.world).toBe('depths');
    }
  });

  it('names the ways to pay as they were named beside its creator', () => {
    let named = 0;
    for (const doc of portals('through')) {
      const shown = salesInputOf(doc, aroundOf(doc), { page: 'through' });
      const { page } = visited(answered(doc, shown, true), shown, DRAWN);
      const ways = (sections: readonly unknown[]) =>
        deriveOfferPathsForPage(
          shown.offer,
          page.course as never,
          sections as never
        );
      expect(ways(page.page.sections)).toEqual(ways(shown.sections));
      if (ways(shown.sections).some(({ name }) => name === 'Mine')) named += 1;
      expect(page.payNote ?? '').toBe(doc.payWords.note);
    }
    expect(named).toBeGreaterThan(10);
  });

  it('with nothing chosen is drawn by the page its space starts with', () => {
    const [doc] = portals(null);
    if (!doc) throw new Error('No portals');
    const shown = salesInputOf(doc, aroundOf(doc), {
      page: pageOf(doc, DRAWN as never),
    });
    const { kit } = visited(answered(doc, shown, true), shown, DRAWN);
    expect(drawnPageOf(kit.design)).toBe(pageOf(doc, DRAWN as never));
  });
});

describe('what a browser is sent', () => {
  const doc: PortalDoc = {
    ...(portals('through')[0] as PortalDoc),
    line: OURS,
    ours: [OURS],
    forYou: 'Hidden forYou',
    needs: 'Hidden needs',
    after: ['Hidden after'],
    faq: [{ question: 'Hidden question', answer: 'Hidden answer' }],
    voices: [{ text: 'Hidden voice', by: 'Hidden name' }],
    guide: {
      name: 'Hidden guide',
      role: '',
      words: '',
      picture: { key: 'hidden-picture', w: 1, h: 1 },
    },
    off: ['why', 'guide', 'voices', 'faq'],
    choices: { through: { world: 'mist' }, touch: { say: 'Hidden choice' } },
    oldWords: [{ part: 'faq', title: true, text: 'Hidden old words' }],
    payWords: {
      ways: { 'tier:gone': { name: 'Hidden way', line: '', points: [] } },
      best: null,
      note: '',
    },
  };
  const sent = () => {
    const shown = salesInputOf(doc, aroundOf(doc), { page: 'through' });
    const answer = answered(doc, shown, true);
    return { answer, page: asPublished(answer, DRAWN as never) };
  };

  it('is nothing that was left off, or was for its creator alone', () => {
    const { page } = sent();
    const all = JSON.stringify(page);
    expect(all).not.toContain('Hidden');
    expect(all).not.toContain('hidden-picture');
    expect(page).not.toHaveProperty('maker');
    expect(page.fromMaker).toBe(true);
  });

  it('is no sentence of ours, that the server keeps for its cards as well', () => {
    expect(JSON.stringify(sent().page.course)).not.toContain(OURS);
  });

  it('is no picture of who leads it, when they were left off', () => {
    const films = {
      intro: null,
      reel: null,
      guidePictureUrl: 'a',
      guidePortraitUrl: 'b',
      guideClip: { playlistUrl: 'c' },
      signatureUrl: 'd',
    } as unknown as CourseSellPreview;
    const { answer } = sent();
    expect(
      Object.values(filmsAsPublished(films, answer) ?? {}).filter(Boolean)
    ).toEqual([]);
    const { maker: _, ...old } = answer;
    expect(filmsAsPublished(films, old)).toBe(films);
    expect(filmsAsPublished(null, answer)).toBeNull();
  });

  it('is an old page as it came, when it was never published from here', () => {
    const { maker: _, ...old } = sent().answer;
    expect(asPublished(old, DRAWN as never)).toBe(old);
  });
});
