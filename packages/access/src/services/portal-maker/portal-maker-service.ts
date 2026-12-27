/**
 * The portal maker's side of the server: a space's portals, each opened,
 * written, and kept as a draft that nobody but its makers can see.
 *
 * Every method is given the space from the session (`requireOrgManagement`) and
 * finds its portal in that space alone. What it answers is in
 * `@codex/shared-types`, `portals.ts`; which portal an id means is `find.ts`.
 *
 * A draft changes nothing that a visitor or a member can open, until it is
 * published (`publish.ts`). What is not a draft happens at once: the address
 * (`portal-addresses.ts`), and being on sale, on the landing page, or deleted
 * (`sale.ts`).
 */
import { isUniqueViolation } from '@codex/database';
import {
  courseSubscriptions,
  courses,
  landingPages,
  portalDrafts,
} from '@codex/database/schema';
import {
  type DraftPicture,
  draftPictureFiles,
  type OrphanedFileService,
  type PortalPictureOwner,
} from '@codex/image-processing';
import {
  BaseService,
  ConflictError,
  InternalServiceError,
  isServiceError,
  NotFoundError,
  type ServiceConfig,
} from '@codex/service-errors';
import type {
  CourseOfferCache,
  PortalDoc,
  PortalDraftSaved,
  PortalEarnings,
  PortalFee,
  PortalMade,
  PortalNotice,
  PortalOnFront,
  PortalPeople,
  PortalPictureKept,
  PortalPiece,
  PortalRow,
  PortalSale,
  PortalWentLive,
  StoredPortal,
} from '@codex/shared-types';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { PortalNotPublishedError } from '../../errors';
import { revenueByCourse } from '../course-revenue';
import { type InsightsPeriod, resolveInsightsWindow } from '../insights-window';
import {
  freeAddress,
  keepAddress,
  keepPublicAddresses,
  slugifyTitle,
  whoHasAddress,
} from '../portal-addresses';
import type { Tx } from '../portal-path';
import { emptyDocument, pictureOf } from './document';
import {
  apartFromFirst,
  type DraftSave,
  discardDraft,
  holdDraft,
  saveDraft,
  stagesAreItsOwn,
} from './drafts';
import {
  type FoundPortal,
  findPortal,
  holdPortal,
  portalsOf,
  stateOf,
} from './find';
import { openPortal } from './open';
import { peopleOf } from './people';
import { findPieces, type PieceSearch } from './pieces';
import { isSamePlan, type PlanChange, type PlanPrices } from './plans';
import { putLive } from './publish';
import { type Asked, readyToPublish } from './ready';
import { rowsOf } from './rows';
import { removePortal, setOnFront, setSale } from './sale';
import { standingOf } from './standing';
import { storedCourses } from './stored';

interface PortalMakerServiceConfig extends ServiceConfig {
  /** Where the pictures a draft lets go of are handed. */
  orphanedFileService: OrphanedFileService;
  /** What the platform keeps of a sale by this creator in this space. */
  feeFor(organizationId: string, creatorId: string): Promise<PortalFee>;
  /**
   * Who sets a monthly and a yearly price at a publish. Null where nobody can:
   * a publish that would change one is refused there.
   */
  plans: PlanPrices | null;
  /**
   * Whether such a price can be set where publishing is done, which is another
   * worker than the one the maker is opened from.
   */
  plansReady: boolean;
  /** What a portal is sold for is kept here for its page and its checkout. */
  offers: CourseOfferCache | undefined;
}

/** Which picture an upload is, and whose files it makes. */
export type PicturePlace =
  | { for: 'cover' | 'guide' | 'choice' }
  | { for: 'stage'; stageId: string };

export interface PictureSpot {
  courseId: string;
  pageId: string;
  /** Whose it is, for the two that the image pipeline names that way. */
  owner: PortalPictureOwner | null;
}

/** What a publish did, for what comes after it. */
interface WentLive {
  id: string;
  dropped: DraftPicture[];
  notice: PortalNotice | null;
  plan: { change: PlanChange; added: unknown } | null;
}

/** The folder of a cover, or of an old page's first picture made one: whose, then its own. */
const COVER_KEY = /^courses\/([0-9a-f-]{36})\/(?:cover|hero)\/[^/]+$/;

export class PortalMakerService extends BaseService {
  private readonly orphans: OrphanedFileService;
  private readonly feeFor: PortalMakerServiceConfig['feeFor'];
  private readonly plans: PlanPrices | null;
  private readonly plansReady: boolean;
  private readonly offers: CourseOfferCache | undefined;

  constructor(config: PortalMakerServiceConfig) {
    super(config);
    this.orphans = config.orphanedFileService;
    this.feeFor = config.feeFor;
    this.plans = config.plans;
    this.plansReady = config.plansReady;
    this.offers = config.offers;
  }

  private transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return (this.db as typeof import('@codex/database').dbWs).transaction(work);
  }

  /** 1. The space's portals, the last changed first. */
  async list(
    organizationId: string,
    { page, limit }: { page: number; limit: number },
    pictureBase: string | undefined
  ): Promise<{ items: PortalRow[]; total: number }> {
    try {
      const portals = await portalsOf(this.db, organizationId);
      const shown = portals.slice((page - 1) * limit, page * limit);
      return {
        total: portals.length,
        items: await rowsOf(this.db, organizationId, shown, {
          pictureBase,
          plansReady: this.plansReady,
        }),
      };
    } catch (error) {
      this.handleError(error, 'PortalMaker.list');
    }
  }

  /** 2. What each portal brought in, and how many pay for it by the month. */
  async earnings(
    organizationId: string,
    period: InsightsPeriod
  ): Promise<PortalEarnings[]> {
    try {
      const portals = await portalsOf(this.db, organizationId);
      const ids = portals.filter(({ own }) => own).map(({ id }) => id);
      if (ids.length === 0) return [];
      const [revenue, paying] = await Promise.all([
        revenueByCourse(
          this.db,
          ids,
          resolveInsightsWindow(period, new Date())
        ),
        this.db
          .select({
            courseId: courseSubscriptions.courseId,
            people: sql<number>`count(DISTINCT ${courseSubscriptions.userId})::int`,
          })
          .from(courseSubscriptions)
          .where(
            and(
              inArray(courseSubscriptions.courseId, ids),
              // Paying now, or about to be asked again. One that is ending pays
              // no more, and one that is paused isn't asked.
              inArray(courseSubscriptions.status, ['active', 'past_due']),
              eq(courseSubscriptions.cancelAtPeriodEnd, false),
              isNull(courseSubscriptions.endedAt)
            )
          )
          .groupBy(courseSubscriptions.courseId),
      ]);
      const monthly = new Map(paying.map((row) => [row.courseId, row.people]));
      return ids.map((id) => ({
        id,
        pence: revenue.get(id)?.pence ?? 0,
        payments: revenue.get(id)?.payments ?? 0,
        monthly: monthly.get(id) ?? 0,
      }));
    } catch (error) {
      this.handleError(error, 'PortalMaker.earnings');
    }
  }

  /**
   * 3. A new portal, with nothing but its name, or with a document of its own
   * (a copy). It has an empty page as well, as every portal has today.
   */
  async make(
    organizationId: string,
    userId: string,
    from: { title: string } | { doc: PortalDoc }
  ): Promise<PortalMade> {
    const doc = 'doc' in from ? from.doc : emptyDocument(from.title);
    try {
      for (let tries = 1; ; tries++) {
        try {
          return await this.transaction((tx) =>
            makePortal(tx, organizationId, userId, doc)
          );
        } catch (error) {
          // Another has taken the address meanwhile: the next one, then.
          if (tries === 3 || !isUniqueViolation(error)) throw error;
        }
      }
    } catch (error) {
      this.handleError(error, 'PortalMaker.make');
    }
  }

  /** 4. One portal, whole. Opening it writes nothing. */
  async open(
    organizationId: string,
    portalId: string,
    userId: string,
    pictureBase: string | undefined
  ): Promise<StoredPortal> {
    try {
      const portal = await this.find(organizationId, portalId);
      return await openPortal(this.db, organizationId, portal, {
        readerId: userId,
        pictureBase,
        feeFor: (creatorId) => this.fee(organizationId, creatorId),
        plansReady: this.plansReady,
      });
    } catch (error) {
      this.handleError(error, 'PortalMaker.open');
    }
  }

  /** 5. Keep the draft, whole. Refused when somebody has saved since. */
  async save(
    organizationId: string,
    portalId: string,
    userId: string,
    save: DraftSave
  ): Promise<PortalDraftSaved> {
    try {
      const { saved, dropped } = await this.transaction(async (tx) => {
        const portal = await this.hold(tx, organizationId, portalId);
        const kept = await saveDraft(tx, organizationId, portal, userId, save);
        await this.nameAnew(tx, portal, save.doc.title.trim());
        if (!portal.own) {
          const now = await this.hold(tx, organizationId, portal.id);
          const { liveRev } = await standingOf(tx, now, save.doc);
          kept.saved.liveRev = liveRev;
        }
        return kept;
      });
      await this.handOver('waitOutDraft', dropped);
      return saved;
    } catch (error) {
      this.handleError(error, 'PortalMaker.save');
    }
  }

  /** 6. Throw the draft away, and open the portal as it is. */
  async discard(
    organizationId: string,
    portalId: string,
    userId: string,
    rev: number,
    pictureBase: string | undefined
  ): Promise<StoredPortal> {
    try {
      const { portal, dropped } = await this.transaction(async (tx) => {
        const portal = await this.hold(tx, organizationId, portalId);
        const dropped = await discardDraft(tx, portal, userId, rev);
        return { portal, dropped };
      });
      await this.handOver('waitOutDraft', dropped);
      return await this.open(organizationId, portal.id, userId, pictureBase);
    } catch (error) {
      this.handleError(error, 'PortalMaker.discard');
    }
  }

  /**
   * 7. Put the draft live. The same press a second time finds it live, and is
   * answered as if it had done it.
   */
  async publish(
    organizationId: string,
    portalId: string,
    userId: string,
    asked: Asked
  ): Promise<PortalWentLive> {
    try {
      const { id, dropped, notice } = await this.putLive(
        organizationId,
        portalId,
        userId,
        asked
      );
      await this.handOver('recordForDraft', dropped);
      this.offers?.changed([id]);
      return { notice };
    } catch (error) {
      this.handleError(error, 'PortalMaker.publish');
    }
  }

  /**
   * One transaction, or two where a price has to be added first: the first looks
   * and writes nothing, so no price is added for a publish that is refused, and
   * the second looks again. What is added is never taken away by a failure: a
   * price that nothing sells harms nobody.
   */
  private async putLive(
    organizationId: string,
    portalId: string,
    userId: string,
    asked: Asked
  ): Promise<WentLive> {
    let plan: WentLive['plan'] = null;
    for (;;) {
      // Kept out here: of a commit whose answer was lost it is all there is.
      const went: { done?: WentLive } = {};
      try {
        const wants = await this.transaction(async (tx) => {
          const portal = await this.hold(tx, organizationId, portalId, {
            course: true,
          });
          const { id } = portal;
          const ready = await readyToPublish(
            tx,
            organizationId,
            portal,
            asked,
            this.plans !== null
          );
          const live: WentLive = { id, dropped: [], notice: null, plan };
          if (ready && this.plans && !isSamePlan(ready.plan, ready.doc.price)) {
            const change: PlanChange = {
              organizationId,
              courseId: id,
              title: ready.doc.title.trim(),
              userId,
              now: ready.plan,
              next: ready.doc.price,
              key: `${id}/${asked.rev}`,
            };
            if (!plan) return change;
            live.notice = await this.plans.write(tx, change, plan.added);
          }
          if (ready)
            live.dropped = await putLive(
              tx,
              organizationId,
              portal,
              userId,
              asked.rev,
              ready
            );
          went.done = live;
          return null;
        });
        if (went.done) return went.done;
        if (wants)
          plan = { change: wants, added: await this.plans?.add(wants) };
      } catch (error) {
        if (isServiceError(error)) throw error;
        // The answer to a commit can be lost, and the commit not. So the row is
        // asked before anybody is told that nothing happened.
        if (
          went.done &&
          (await this.isLive(organizationId, portalId, asked.rev))
        )
          return went.done;
        throw new PortalNotPublishedError(error);
      }
    }
  }

  /** Whether that very draft was published. Waits for whoever writes it still. */
  private isLive(
    organizationId: string,
    portalId: string,
    rev: number
  ): Promise<boolean> {
    return this.transaction(async (tx) => {
      const { id } = await this.hold(tx, organizationId, portalId);
      return (await holdDraft(tx, id))?.publishedRev === rev;
    });
  }

  /** 8. Off sale, or back on, at once. */
  async sale(
    organizationId: string,
    portalId: string,
    on: boolean
  ): Promise<PortalSale> {
    try {
      const { id, sale } = await this.transaction(async (tx) => {
        const portal = await this.hold(tx, organizationId, portalId, {
          course: true,
        });
        const sale = await setSale(tx, organizationId, portal, on);
        return { id: portal.id, sale };
      });
      this.offers?.changed([id]);
      return sale;
    } catch (error) {
      this.handleError(error, 'PortalMaker.sale');
    }
  }

  /** 9. Shown on the space's landing page, or not. */
  async onFront(
    organizationId: string,
    portalId: string,
    on: boolean
  ): Promise<PortalOnFront> {
    try {
      await this.transaction(async (tx) => {
        const portal = await this.hold(tx, organizationId, portalId, {
          course: true,
        });
        await setOnFront(tx, portal, on);
      });
      return { onFront: on };
    } catch (error) {
      this.handleError(error, 'PortalMaker.onFront');
    }
  }

  /** 12. Delete it. 409 with who has it, while anybody does. */
  async remove(organizationId: string, portalId: string): Promise<void> {
    try {
      const { id, dropped } = await this.transaction(async (tx) => {
        const portal = await this.hold(tx, organizationId, portalId, {
          course: true,
        });
        const dropped = await removePortal(tx, organizationId, portal);
        return { id: portal.id, dropped };
      });
      this.offers?.changed([id]);
      await this.handOver('recordForDraft', dropped);
    } catch (error) {
      this.handleError(error, 'PortalMaker.remove');
    }
  }

  /**
   * 13. Move it to another address, at once: an address is no part of a draft.
   * Links to one that was public lead on from now on. A page that still shares
   * the first one's course moves by itself, and goes on showing what it did.
   */
  async moveTo(
    organizationId: string,
    portalId: string,
    slug: string
  ): Promise<{ slug: string }> {
    try {
      return await this.transaction(async (tx) => {
        const portal = await this.hold(tx, organizationId, portalId, {
          course: true,
        });
        const { page } = portal;
        if (page.slug === slug) return { slug };
        if (!portal.own) await apartFromFirst(tx, portal);
        const holder = await whoHasAddress(tx, organizationId, slug, {
          pageId: page.id,
          courseId: portal.id,
        });
        if (holder)
          throw new ConflictError(
            holder.now
              ? `“${holder.title}” has this address already`
              : `“${holder.title}” had this address, and links to it still lead there`
          );
        await tx
          .update(landingPages)
          .set({ slug })
          .where(eq(landingPages.id, page.id));
        if (!portal.own) {
          // Public once, before addresses were written down: a link to it leads
          // to the first one, which sold it with this page.
          if (page.publishedAt && portal.course)
            await keepAddress(tx, organizationId, page.slug, portal.course.id, {
              ifFree: true,
            });
          return { slug };
        }
        // Before the addresses: today's builder, publishing a second page, has
        // the course already when it writes down this one's.
        await tx.update(courses).set({ slug }).where(eq(courses.id, portal.id));
        await keepPublicAddresses(tx, organizationId, portal.id, page, {
          slug,
          status: page.status,
        });
        return { slug };
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictError('Another portal has just taken this address');
      this.handleError(error, 'PortalMaker.moveTo');
    }
  }

  /** The chooser: every piece of the space. */
  async pieces(
    organizationId: string,
    search: PieceSearch,
    pictureBase: string | undefined
  ): Promise<{ items: PortalPiece[]; total: number }> {
    try {
      return await findPieces(this.db, organizationId, search, pictureBase);
    } catch (error) {
      this.handleError(error, 'PortalMaker.pieces');
    }
  }

  /** 11. Who is inside, how far they are, and what it brought in. */
  async people(
    organizationId: string,
    portalId: string,
    period: InsightsPeriod
  ): Promise<PortalPeople> {
    try {
      const portal = await this.find(organizationId, portalId);
      // Nobody is ever inside a second page: they hold the course it shares.
      const stored = portal.own
        ? await storedCourses(this.db, [portal.id])
        : undefined;
      return await peopleOf(
        this.db,
        portal.id,
        stored?.get(portal.id)?.stages ?? [],
        period
      );
    } catch (error) {
      this.handleError(error, 'PortalMaker.people');
    }
  }

  /**
   * 10, before anything is stored: whose files the picture will be. A stage's
   * id is the maker's own, and its first save may still be on its way, so one
   * nobody has yet is right. One of another portal isn't. Its files go by an id
   * of their own: a picture's address is public, and the stage's id is only in
   * a draft.
   */
  async spotFor(
    organizationId: string,
    portalId: string,
    place: PicturePlace
  ): Promise<PictureSpot> {
    try {
      const { id, page } = await this.find(organizationId, portalId);
      const spot = { courseId: id, pageId: page.id };
      if (place.for === 'stage') {
        await stagesAreItsOwn(this.db, id, [place.stageId]);
        return {
          ...spot,
          owner: {
            imageType: 'stage_picture',
            entityType: 'course_stage',
            entityId: crypto.randomUUID(),
          },
        };
      }
      return {
        ...spot,
        owner:
          place.for === 'guide'
            ? {
                imageType: 'course_guide',
                entityType: 'course',
                entityId: id,
              }
            : null,
      };
    } catch (error) {
      this.handleError(error, 'PortalMaker.spotFor');
    }
  }

  /**
   * 10, once it is stored: only the draft will name it, and it doesn't yet, so
   * the clean-up looks for it in a week. A page's own picture was handed over
   * by its upload, and its key doesn't say its size.
   */
  async kept(
    place: PicturePlace,
    stored: { key: string; url: string; width?: number; height?: number }
  ): Promise<PortalPictureKept> {
    const { key, url: address } = stored;
    if (place.for === 'choice')
      return {
        key,
        w: stored.width ?? null,
        h: stored.height ?? null,
        address,
      };
    await this.handOver('recordForDraft', [{ key }]);
    return { ...(pictureOf(key) ?? { key, w: null, h: null }), address };
  }

  /**
   * 10, a cover's drawings: the cover they are of, once it is known to be of a
   * portal in this space. A copy names the first one's cover, in its folder.
   */
  async coverToDraw(
    organizationId: string,
    portalId: string,
    key: string
  ): Promise<{
    courseId: string;
    coverImageKey: string;
    coverEngraving: null;
  }> {
    try {
      await this.find(organizationId, portalId);
      const courseId = COVER_KEY.exec(key)?.[1];
      if (!courseId || !(await this.isOfSpace(organizationId, courseId)))
        throw new NotFoundError('This cover was not found');
      return { courseId, coverImageKey: key, coverEngraving: null };
    } catch (error) {
      this.handleError(error, 'PortalMaker.coverToDraw');
    }
  }

  /** The drawings are stored, and no draft names them yet. */
  async drawn(key: string, word: string): Promise<void> {
    await this.handOver('recordForDraft', [{ key, word }]);
  }

  // ── What they share ───────────────────────────────────────────────────────

  private async find(
    organizationId: string,
    portalId: string
  ): Promise<FoundPortal> {
    const portal = await findPortal(this.db, organizationId, portalId);
    if (!portal) throw new NotFoundError('Portal not found');
    return portal;
  }

  /** To write it: as it is once nobody else is writing it. `course`: that too. */
  private async hold(
    tx: Tx,
    organizationId: string,
    portalId: string,
    also?: { course: boolean }
  ): Promise<FoundPortal> {
    const portal = await holdPortal(tx, organizationId, portalId, also);
    if (!portal) throw new NotFoundError('Portal not found');
    return portal;
  }

  /**
   * A portal of this space, deleted or not: a copy goes on naming the cover of
   * the one it was made from.
   */
  private async isOfSpace(
    organizationId: string,
    courseId: string
  ): Promise<boolean> {
    if (await findPortal(this.db, organizationId, courseId)) return true;
    const [course] = await this.db
      .select({ id: courses.id })
      .from(courses)
      .where(
        and(
          eq(courses.id, courseId),
          eq(courses.organizationId, organizationId)
        )
      )
      .limit(1);
    return course !== undefined;
  }

  /**
   * One nobody has ever seen is called what its draft calls it, everywhere in
   * the studio. The name people know changes at a publish.
   */
  private async nameAnew(
    tx: Tx,
    portal: FoundPortal,
    title: string
  ): Promise<void> {
    if (stateOf(portal) !== 'draft' || !title || title === portal.page.title)
      return;
    await tx
      .update(landingPages)
      .set({ title })
      .where(eq(landingPages.id, portal.page.id));
    await tx.update(courses).set({ title }).where(eq(courses.id, portal.id));
  }

  /** Null, and said in the logs, when it can't be read: nothing hangs on it. */
  private async fee(
    organizationId: string,
    creatorId: string
  ): Promise<PortalFee | null> {
    try {
      return await this.feeFor(organizationId, creatorId);
    } catch (error) {
      this.obs.warn('The fee of a portal could not be read', {
        organizationId,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Hand pictures a draft doesn't name to the clean-up, which asks the drafts
   * again before it takes one: those it let go of, or new ones it doesn't name
   * yet. The draft is saved, so this never fails it.
   */
  private async handOver(
    how: 'waitOutDraft' | 'recordForDraft',
    pictures: readonly DraftPicture[]
  ): Promise<void> {
    const files = draftPictureFiles(pictures);
    if (files.length === 0) return;
    try {
      await this.orphans[how](files);
    } catch (error) {
      this.obs.error('Pictures of a portal draft are not tracked for cleanup', {
        r2Keys: files.map(({ r2Key }) => r2Key).slice(0, 20),
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

async function makePortal(
  tx: Tx,
  organizationId: string,
  userId: string,
  doc: PortalDoc
): Promise<PortalMade> {
  const title = doc.title.trim() || 'Untitled';
  const slug = await freeAddress(tx, organizationId, slugifyTitle(title));
  const mine = { organizationId, creatorId: userId, slug, title };
  const [course] = await tx
    .insert(courses)
    .values({ ...mine, status: 'draft' })
    .returning();
  if (!course) throw new InternalServiceError('A portal was not written');
  const { id } = course;
  await stagesAreItsOwn(
    tx,
    id,
    doc.stages.map((stage) => stage.id)
  );
  await tx.insert(landingPages).values({
    ...mine,
    pageType: 'course',
    status: 'draft',
    subjectType: 'course',
    subjectId: id,
    sections: [],
    design: { style: 'bold' },
  });
  await tx.insert(portalDrafts).values({
    courseId: id,
    organizationId,
    doc,
    rev: 1,
    savedBy: userId,
  });
  return { id, slug, rev: 1 };
}
