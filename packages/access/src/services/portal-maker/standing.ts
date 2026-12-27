/**
 * A portal as it is without its draft: what visitors have, or would go back to.
 * On its old page until it is published from the maker, and a document then.
 */
import type { DatabaseClient } from '@codex/database';
import {
  courses,
  courseTestimonials,
  landingPages,
} from '@codex/database/schema';
import type {
  OldPortalPage,
  PageSection,
  PageSeo,
  PortalDoc,
  PortalState,
  SectionDesign,
} from '@codex/shared-types';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Tx } from '../portal-path';
import { emptyDocument, pictureOf } from './document';
import { type FoundPortal, stateOf, wasOnSale } from './find';
import { publishedOf } from './published';
import { storedCourses } from './stored';

export interface Standing {
  /** Null once it was published from the maker, and when there is nothing. */
  oldPage: OldPortalPage | null;
  /** What it was published from in the maker, else null. */
  live: PortalDoc | null;
  /** `OpenPortal.liveRev`. */
  liveRev: string;
}

export async function standingOf(
  db: DatabaseClient | Tx,
  portal: FoundPortal,
  draft: PortalDoc | null
): Promise<Standing> {
  const live = portal.own ? await publishedOf(db, portal.id) : null;
  const state = stateOf(portal);
  if (live) return { oldPage: null, live, liveRev: await markOf(state, live) };
  const page = await oldPageOf(db, portal);
  // One that was made in the maker has a page as well, with nothing on it, which
  // nobody has ever seen. Today's builder can leave one as empty, and what its
  // course holds is only there: it has no draft yet.
  if (!page) return { oldPage: null, live: null, liveRev: '' };
  // A save gives one that nobody has seen its name, which is no change here. The
  // same with a draft and without: what today's builder has put into it since is
  // told before a publish writes over it, though nothing of it is shown.
  const liveRev = await markOf(state, {
    ...page,
    title: page.wasPublic ? page.title : '',
  });
  const empty = !page.wasPublic && page.sections.length === 0;
  return { oldPage: draft && empty ? null : page, live: null, liveRev };
}

/**
 * The same for the same content, and another for any other. On sale or not is
 * part of it: a publish puts a portal back on, which somebody who has it open as
 * on sale has to be told first.
 */
async function markOf(
  state: PortalState,
  standing: OldPortalPage | PortalDoc
): Promise<string> {
  return hexOf(JSON.stringify([state, standing]));
}

async function hexOf(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text)
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** An old page's pictures, pieces and films, as a document would name them. */
export const namedBy = (oldPage: OldPortalPage): PortalDoc => ({
  ...emptyDocument(oldPage.title),
  cover: oldPage.cover,
  guide: { ...emptyDocument('').guide, picture: oldPage.guide.picture },
  firstPicture: oldPage.firstPicture,
  stages: oldPage.stages,
  film: oldPage.intro,
});

/** Its page as today's builder keeps it, with what its course holds. */
async function oldPageOf(
  db: DatabaseClient | Tx,
  portal: FoundPortal
): Promise<OldPortalPage | null> {
  const { page, course, own } = portal;
  const [written] = await db
    .select({
      sections: landingPages.sections,
      design: landingPages.design,
      seo: landingPages.seo,
      kicker: courses.kicker,
      guide: courses.guide,
      guidePictureKey: courses.guidePictureKey,
      firstPictureKey: courses.heroImageKey,
      clip: courses.heroMediaId,
      reel: courses.previewVideoMediaId,
    })
    .from(landingPages)
    .leftJoin(courses, eq(courses.id, course?.id ?? page.id))
    .where(eq(landingPages.id, page.id))
    .limit(1);
  const sections = (written?.sections as PageSection[] | null) ?? [];
  if (!written) return null;

  const [stored, voices] = course
    ? await Promise.all([
        storedCourses(db, [course.id]),
        db
          .select({
            quote: courseTestimonials.quote,
            name: courseTestimonials.authorName,
            context: courseTestimonials.authorContext,
          })
          .from(courseTestimonials)
          .where(
            and(
              eq(courseTestimonials.courseId, course.id),
              isNull(courseTestimonials.deletedAt)
            )
          )
          // Two in one place always the same way: `liveRev` is made of it.
          .orderBy(
            asc(courseTestimonials.sortOrder),
            asc(courseTestimonials.id)
          ),
      ])
    : [];
  const has = course && stored?.get(course.id);
  // A second page becomes a portal of its own at its first save, so its stages
  // are new ones: two portals can't hold the same stage. It has no price, as a
  // duplicate never had. One that is public is shown as it is; it can't be
  // saved here (`ownCourse`).
  const splits = !own && page.status !== 'published';
  const cover = pictureOf(course?.coverImageKey ?? null);
  return {
    wasPublic: wasOnSale(portal),
    title: page.title,
    sections,
    design: (written.design as SectionDesign | null) ?? null,
    seo: (written.seo as PageSeo | null) ?? null,
    kicker: written.kicker ?? null,
    lede: course?.lede ?? null,
    guide: {
      name: written.guide?.name ?? '',
      bio: written.guide?.bio ?? null,
      quote: written.guide?.quote ?? null,
      picture: pictureOf(written.guidePictureKey ?? null),
    },
    voices: voices ?? [],
    cover: cover && { ...cover, drawn: course?.coverEngraving ?? null },
    firstPicture: pictureOf(written.firstPictureKey ?? null),
    intro: course?.introVideoMediaId ?? null,
    clip: written.clip ?? null,
    reel: written.reel ?? null,
    stages: await Promise.all(
      (has?.stages ?? []).map(async (stage) =>
        splits ? { ...stage, id: await stageIdIn(page.id, stage.id) } : stage
      )
    ),
    price: has && !splits ? has.price : emptyDocument('').price,
  };
}

/** The same new id for a second page's stage at every opening, until it is saved. */
async function stageIdIn(pageId: string, stageId: string): Promise<string> {
  const hex = await hexOf(`${pageId}/${stageId}`);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}
