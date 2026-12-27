/**
 * A portal that was published from the maker, in the shape that its page and
 * its checkout take already. So neither knows where a portal came from, and one
 * that nobody has published from here is not touched by a line of this.
 *
 * Its words are made by what draws the page beside its creator (`pageWordsOf`).
 * Its path, its price and its films are the page's own reads, as for any other.
 *
 * WHAT IS LEFT OF THE DOCUMENT STAYS ON THE SERVER. This runs in a server load,
 * and what it returns is all that a browser is sent.
 */
import type { CourseSellPreview, JourneyCoursePage } from '@codex/shared-types';
import { DEFAULT_PAGE_STYLE } from '$lib/page-builder/kit/model/ids';
import { pageOf } from './blank';
import { pageWordsOf, TODAY, worldOf } from './visitor';

export interface PublishedPage extends Omit<JourneyCoursePage, 'maker'> {
  /** What to have ready. Only a portal from the maker says it. */
  needs?: string | null;
  /** Its creator's own line beside the price, at the checkout. */
  payNote?: string;
  /** It is changed in the maker: today's builder doesn't open it. */
  fromMaker?: true;
}

export function asPublished(
  whole: JourneyCoursePage,
  org: Parameters<typeof pageOf>[1]
): PublishedPage {
  if (!whole.maker) return whole;
  const {
    maker: { doc, pictures },
    ...given
  } = whole;
  const page = pageOf(doc, org);
  const words = pageWordsOf(doc, pictures, { page });
  return {
    ...given,
    fromMaker: true,
    page: {
      ...given.page,
      sections: words.sections as JourneyCoursePage['page']['sections'],
      design: {
        // These sections are in today's own words already (`upgradePage`).
        style: DEFAULT_PAGE_STYLE,
        ...(page === TODAY ? {} : { page }),
        world: worldOf(doc, page) || undefined,
        lettered: words.lettered,
      } as JourneyCoursePage['page']['design'],
    },
    course: {
      ...given.course,
      // The server keeps the line for its cards too, and the page falls back on
      // that: a sentence of ours that a drawn page skips would come back in.
      lede: words.line || null,
      kicker: null,
      heroImageUrl: words.firstPicture,
      // A clip behind the first words is an old page's own.
      filmsAttached: given.course.filmsAttached && {
        ...given.course.filmsAttached,
        hero: false,
      },
    },
    testimonials: words.testimonials,
    needs: words.needs,
    ...(doc.payWords.note.trim() && { payNote: doc.payWords.note.trim() }),
  };
}

/** Who leads it was left off the page: then no picture of them is sent to it. */
export function filmsAsPublished<P extends Partial<CourseSellPreview>>(
  films: P | null,
  { maker }: JourneyCoursePage
): P | null {
  if (!films || !maker?.doc.off.includes('guide')) return films;
  return {
    ...films,
    guidePictureUrl: null,
    guidePortraitUrl: null,
    guideClip: null,
    signatureUrl: null,
  };
}
