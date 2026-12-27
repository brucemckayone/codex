/**
 * A published portal as anybody may have it. The whole answer can be read by
 * whoever asks for it, whatever their page then draws. So what its creator left
 * off the page is not in it, nor what they answered for a page that isn't used,
 * nor what they call a way to pay that isn't there. Their words are kept, in the
 * maker.
 */
import type { DatabaseClient } from '@codex/database';
import {
  brandingSettings,
  courses,
  organizations,
} from '@codex/database/schema';
import type {
  PortalChoice,
  PortalDoc,
  PortalDocPrice,
  PortalPayWords,
  VisitorPortal,
} from '@codex/shared-types';
import {
  DEFAULT_PORTAL_PAGE,
  LOOK_KEY,
  mayChooseLook,
  PORTAL_PAGES,
  type PortalPageCard,
  type PortalPageField,
  TODAY_PAGE,
} from '@codex/validation/pure';
import { eq, type SQL, sql } from 'drizzle-orm';
import { emptyDocument } from './document';
import { addressesOf } from './pictures';
import { documentOfRow, type PublishedRow } from './published';
import { plansAndMemberships } from './stored';

/**
 * Null while its page is still today's builder's, and nothing is read to say so:
 * the page has the course's row already.
 */
export async function visitorPortalOf(
  db: DatabaseClient,
  organizationId: string,
  course: PublishedRow & { id: string; priceCents: number | null },
  pictureBase: string | undefined
): Promise<VisitorPortal | null> {
  const doc = documentOfRow(course);
  if (!doc) return null;
  const [ways, draws] = await Promise.all([
    plansAndMemberships(db, [course.id]),
    drawsPages(db, organizationId),
  ]);
  const price = {
    ...doc.price,
    ...ways.get(course.id),
    once: course.priceCents || null,
  };
  const seen = asSeen({ ...doc, price }, draws);
  return {
    doc: seen,
    pictures: addressesOf([{ ...emptyDocument(''), ...seen }], pictureBase),
  };
}

/**
 * Whoever leads it was left off its page. For the reads that answer their
 * picture, signature or film, which stay on the course. Never so while its page
 * is today's builder's.
 */
export const guideIsOff = (): SQL<boolean> =>
  sql<boolean>`COALESCE((${courses.words} -> 'off') @> '["guide"]'::jsonb, false)`;

/** Whether this space's pages are drawn ones: the web's `lookOf`, from the row. */
async function drawsPages(
  db: DatabaseClient,
  organizationId: string
): Promise<boolean> {
  const [space] = await db
    .select({
      slug: organizations.slug,
      overrides: brandingSettings.tokenOverrides,
    })
    .from(organizations)
    .leftJoin(
      brandingSettings,
      eq(brandingSettings.organizationId, organizations.id)
    )
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!space?.overrides || !mayChooseLook(space.slug)) return false;
  try {
    return JSON.parse(space.overrides)?.[LOOK_KEY] === 'drawn';
  } catch {
    // Not to be read, so it is no look: the web takes it so too.
    return false;
  }
}

/** The document, with only what the page that draws it shows. */
export function asSeen(doc: PortalDoc, draws: boolean): VisitorPortal['doc'] {
  // The path, the price and the films come with the page's own reads.
  const { oldWords: _, stages: _s, price, film: _f, ...all } = doc;
  const page = draws ? (doc.page ?? DEFAULT_PORTAL_PAGE) : TODAY_PAGE;
  const isToday = page === TODAY_PAGE;
  const on = (part: PortalDoc['off'][number]) => !doc.off.includes(part);
  const card: PortalPageCard | undefined = PORTAL_PAGES.find(
    ({ id }) => id === page
  );
  const shows = (field: PortalPageField) => card?.shows.includes(field);
  const answers = { ...doc.choices[page] };
  const leaveOut = (when: boolean, ...keys: string[]) => {
    if (when) for (const key of keys) delete answers[key];
  };
  if (isToday) {
    leaveOut(!on('why'), 'signs');
    leaveOut(!on('guide'), 'story', 'credentials');
    leaveOut(answers.turn === false, 'before', 'nowTitle', 'afterTitle');
    leaveOut(answers.feel === false, 'feels');
    leaveOut(answers.reelOn === false, 'reel');
  }
  const nobody = emptyDocument('').guide;
  // Today's page has a switch of its own for what will be different.
  const changes = isToday ? answers.turn !== false : on('why');
  return {
    ...all,
    forYou: on('why') ? doc.forYou : '',
    needs: on('why') && shows('needs') ? doc.needs : '',
    after: changes ? doc.after : [],
    guide: on('guide')
      ? {
          ...doc.guide,
          picture: shows('guidePicture') ? doc.guide.picture : null,
        }
      : nobody,
    voices: on('voices') ? doc.voices : [],
    faq: on('faq') ? doc.faq : [],
    choices: hasAny(answers) ? { [page]: answers } : {},
    firstPicture: isToday ? doc.firstPicture : null,
    payWords: ofWhatIsSold(doc.payWords, price),
  };
}

const hasAny = (answers: Record<string, PortalChoice>) =>
  Object.keys(answers).length > 0;

function ofWhatIsSold(
  { ways, best, note }: PortalPayWords,
  { once, monthly, yearly, memberships }: PortalDocPrice
): PortalPayWords {
  const sold = new Set([
    ...(once === null ? [] : ['purchase']),
    ...(monthly === null ? [] : ['subscription-monthly']),
    ...(yearly === null ? [] : ['subscription-annual']),
    ...memberships.map((id) => `tier:${id}`),
  ]);
  return {
    ways: Object.fromEntries(
      Object.entries(ways).filter(([id]) => sold.has(id))
    ),
    best: best && sold.has(best) ? best : null,
    note,
  };
}
