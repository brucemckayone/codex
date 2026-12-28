/** One portal opened in the maker, with all that its steps need at once. */
import type { DatabaseClient } from '@codex/database';
import {
  courses,
  courseTestimonials,
  landingPages,
  users,
} from '@codex/database/schema';
import type {
  OldPortalPage,
  PageSection,
  PageSeo,
  PortalFee,
  SectionDesign,
  StoredPortal,
} from '@codex/shared-types';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { creatorCanBePaid } from '../course-payouts';
import { emptyDocument, filmsOf, pictureOf, piecesOf } from './document';
import { draftsOf } from './drafts';
import {
  creatorOf,
  type FoundPortal,
  isPageUp,
  stateOf,
  wasOnSale,
} from './find';
import { countInside, NOBODY } from './inside';
import { addressesOf } from './pictures';
import { type NamedPiece, nameFilms, namePieces } from './pieces';
import { membershipsOf, storedCourses } from './stored';

export interface OpenDeps {
  /** Who opens it. */
  readerId: string;
  pictureBase: string | undefined;
  /** What the platform keeps of a sale by this creator, or null. */
  feeFor(creatorId: string): Promise<PortalFee | null>;
}

export async function openPortal(
  db: DatabaseClient,
  organizationId: string,
  portal: FoundPortal,
  { readerId, pictureBase, feeFor }: OpenDeps
): Promise<StoredPortal> {
  const creatorId = creatorOf(portal);
  const [page, drafts, inside, memberships, payoutsReady, payoutsOf, fee] =
    await Promise.all([
      oldPageOf(db, portal),
      draftsOf(db, [portal.id]),
      portal.own ? countInside(db, [portal.id]) : new Map<string, never>(),
      membershipsOf(db, organizationId),
      creatorId ? creatorCanBePaid(db, creatorId) : false,
      whosePayouts(db, creatorId, readerId),
      creatorId ? feeFor(creatorId) : null,
    ]);
  const draft = drafts.get(portal.id);
  // One that was made in the maker has a page as well, with nothing on it, which
  // nobody has ever seen. Today's builder can leave one as empty, and what its
  // course holds is only there: it has no draft yet.
  const oldPage =
    draft?.doc && page?.sections.length === 0 && !page.wasPublic ? null : page;
  // The old page's pictures, pieces and films, as a document would name them.
  const old = oldPage && {
    ...emptyDocument(oldPage.title),
    cover: oldPage.cover,
    guide: { ...emptyDocument('').guide, picture: oldPage.guide.picture },
    firstPicture: oldPage.firstPicture,
    stages: oldPage.stages,
    film: oldPage.intro,
  };
  const documents = [draft?.doc ?? null, old].filter((doc) => doc !== null);
  const [pieces, films] = await Promise.all([
    namePieces(db, organizationId, documents.flatMap(piecesOf), pictureBase),
    nameFilms(db, organizationId, [
      ...documents.flatMap(filmsOf),
      ...[oldPage?.clip, oldPage?.reel].filter(
        (id): id is string => typeof id === 'string'
      ),
    ]),
  ]);
  return {
    id: portal.id,
    state: stateOf(portal),
    slug: portal.page.slug,
    pageUp: isPageUp(portal),
    onFront: portal.page.featured,
    rev: draft?.rev ?? 0,
    draft: draft?.doc ?? null,
    live: null,
    pictures: addressesOf(documents, pictureBase),
    pieces: Object.fromEntries(
      [...pieces].map(([id, piece]) => [id, withoutSeconds(piece)])
    ),
    films: {
      // The film it opens with is said to be gone when it can't be found.
      ...Object.fromEntries(
        documents.flatMap(({ film }) =>
          film ? [[film, { title: '', minutes: null, gone: true }]] : []
        )
      ),
      ...Object.fromEntries(films),
    },
    inside: inside.get(portal.id) ?? NOBODY,
    memberships,
    payoutsReady,
    payoutsOf,
    fee,
    from: oldPage ? 'oldPage' : 'maker',
    oldPage,
  };
}

const withoutSeconds = ({ seconds: _, ...piece }: NamedPiece) => piece;

async function whosePayouts(
  db: DatabaseClient,
  creatorId: string | null,
  readerId: string
): Promise<StoredPortal['payoutsOf']> {
  if (creatorId === readerId) return { you: true };
  if (!creatorId) return { you: false, name: null };
  const [creator] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, creatorId))
    .limit(1);
  return { you: false, name: creator?.name ?? null };
}

/** Its page as today's builder keeps it, with what its course holds. */
async function oldPageOf(
  db: DatabaseClient,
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
          .orderBy(asc(courseTestimonials.sortOrder)),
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
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${pageId}/${stageId}`)
  );
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}
