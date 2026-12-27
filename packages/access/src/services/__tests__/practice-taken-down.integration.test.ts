/**
 * A practice taken down stays open to the people in its portal, whatever kind
 * it was, and to nobody else: its place in the portal, its film, and its own
 * address. It is still in no list, for them either.
 *
 * Real DB. Every row hangs off this file's own organisations and people.
 */
import { randomUUID } from 'node:crypto';
import { CategoriesService, ContentService } from '@codex/content';
import {
  content,
  contentCategories,
  courseStages,
  courses,
  courseTierAccess,
  entitlements,
  mediaItems,
  organizationFollowers,
  organizationMemberships,
  purchases,
  subscriptions,
} from '@codex/database/schema';
import {
  createTestMediaItem,
  gateContentToTiers,
  takeFirst,
} from '@codex/test-utils';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { AccessDeniedError, ContentNotFoundError } from '../../errors';
import { DAY, portalWorld } from './helpers/portal-world';

const world = await portalWorld();
const { db, journey, access, creator, orgId, tierId } = world;
const { person, portal, practice, page } = world;

afterAll(() => world.clear());

/** The four kinds of piece, and the fifth that is only ever in a portal. */
const KINDS: [string, Parameters<typeof practice>[1]][] = [
  ['free', { isFree: true }],
  ['for followers', { isFree: false, isFollowerGated: true }],
  ['for members', { isFree: false }],
  ['sold by itself', { isFree: false, isPurchasable: true, priceCents: 900 }],
  ['only in its portal', { isFree: false, courseOnly: true }],
];
type Kind = (typeof KINDS)[number];

/** A film of this kind in a portal of its own, out now. */
async function filmIn(
  [kind, values]: Kind,
  more: Parameters<typeof practice>[1] = {}
) {
  const { id: courseId, stageId } = await portal();
  const media = takeFirst(
    await db
      .insert(mediaItems)
      .values(createTestMediaItem({ creatorId: creator }))
      .returning()
  );
  const contentId = await practice(stageId, {
    contentType: 'video',
    mediaItemId: media.id,
    ...values,
    ...more,
  });
  if (kind === 'for members') {
    await gateContentToTiers(db, {
      contentId,
      organizationId: orgId,
      tierIds: [tierId],
    });
  }
  const { slug } = takeFirst(
    await db
      .select({ slug: content.slug })
      .from(content)
      .where(eq(content.id, contentId))
  );
  return { courseId, stageId, contentId, slug };
}
type Film = Awaited<ReturnType<typeof filmIn>>;

const takeDown = ({ contentId }: Pick<Film, 'contentId'>) =>
  db.update(content).set({ status: 'draft' }).where(eq(content.id, contentId));

/** What each door answers. Anything but a refusal of access is a failure. */
async function doors(userId: string, film: Film) {
  const refusal = (error: unknown) => {
    if (error instanceof AccessDeniedError) return 'refused';
    if (error instanceof ContentNotFoundError) return 'not found';
    throw error;
  };
  return {
    opens: await access.canView(userId, film.contentId),
    film: await access
      .getStreamingUrl(userId, {
        contentId: film.contentId,
        expirySeconds: 600,
      })
      .then((r) => (r.streamingUrl ? 'plays' : 'nothing to play'), refusal),
    address: await access
      .getWithdrawnContent(userId, { orgId, slug: film.slug })
      .then((r) => r.held, refusal),
  };
}
const OPEN = {
  opens: true,
  film: 'plays',
  address: { by: 'course', until: null },
};
const SHUT = { opens: false, film: 'refused', address: 'not found' };

const follower = async (membership: 'ended' | 'none') => {
  const userId = await person(membership);
  await db
    .insert(organizationFollowers)
    .values({ organizationId: orgId, userId });
  return userId;
};

describe.each(KINDS)('a practice that was %s, taken down', (...kind) => {
  it('opens to a member in its portal: there, the film, and its address', async () => {
    const film = await filmIn(kind);
    const member = await person();
    await takeDown(film);

    const there = await journey.getInCoursePractice(
      member,
      film.courseId,
      film.slug
    );
    expect(there?.practice.contentId).toBe(film.contentId);
    expect(await doors(member, film)).toEqual(OPEN);
  });

  it('opens to somebody who bought the portal and has no membership', async () => {
    const film = await filmIn(kind);
    const buyer = await person('none');
    await db.insert(entitlements).values({
      userId: buyer,
      courseId: film.courseId,
      organizationId: orgId,
      source: 'course_purchase',
    });
    await takeDown(film);
    expect(await doors(buyer, film)).toEqual(OPEN);
  });

  it('opens to nobody else', async () => {
    const film = await filmIn(kind);
    await takeDown(film);

    const team = await person('none');
    await db.insert(organizationMemberships).values({
      organizationId: orgId,
      userId: team,
      role: 'admin',
      status: 'active',
    });
    // A live membership, of a plan that this portal is not in.
    const elsewhere = await filmIn(kind);
    await takeDown(elsewhere);
    await db
      .delete(courseTierAccess)
      .where(eq(courseTierAccess.courseId, elsewhere.courseId));

    expect(await doors(await person('none'), film)).toEqual(SHUT);
    expect(await doors(await person('ended'), film)).toEqual(SHUT);
    expect(await doors(await follower('none'), film)).toEqual(SHUT);
    expect(await doors(await follower('ended'), film)).toEqual(SHUT);
    expect(await doors(team, film)).toEqual(SHUT);
    expect(await doors(await person(), elsewhere)).toEqual(SHUT);
    // Nobody signed in: the other two doors ask for a person first.
    expect(await access.canView(null, film.contentId)).toBe(false);
  });

  it('shuts when their membership ends', async () => {
    const film = await filmIn(kind);
    const member = await person();
    await takeDown(film);
    expect(await doors(member, film)).toEqual(OPEN);
    await db
      .update(subscriptions)
      .set({ currentPeriodEnd: new Date(Date.now() - DAY) })
      .where(eq(subscriptions.userId, member));
    expect(await doors(member, film)).toEqual(SHUT);
  });
});

describe('a practice for followers that is out', () => {
  const out = async () =>
    filmIn(['for followers', { isFree: false, isFollowerGated: true }]);
  const plays = { opens: true, film: 'plays', address: 'not found' };

  it('opens to somebody who bought its portal and does not follow', async () => {
    const film = await out();
    const buyer = await person('none');
    await db.insert(entitlements).values({
      userId: buyer,
      courseId: film.courseId,
      organizationId: orgId,
      source: 'course_purchase',
    });
    // Its address is the public list's while it is out, not the withdrawn read.
    expect(await doors(buyer, film)).toEqual(plays);
    const there = await journey.getInCoursePractice(
      buyer,
      film.courseId,
      film.slug
    );
    expect(there?.practice.contentId).toBe(film.contentId);

    await db
      .update(entitlements)
      .set({ revokedAt: new Date() })
      .where(eq(entitlements.userId, buyer));
    expect(await doors(buyer, film)).toEqual(SHUT);
  });

  it('opens to a follower outside the portal, and to nobody else outside it', async () => {
    const film = await out();
    expect(await doors(await follower('none'), film)).toEqual(plays);
    expect(await doors(await person('none'), film)).toEqual(SHUT);
    expect(await doors(await person('ended'), film)).toEqual(SHUT);
    expect(await access.canView(null, film.contentId)).toBe(false);
  });

  it.each([
    ['on offer', 'followers_only', 'a follow opens it'],
    ['taken down', 'purchase_dispute', 'only the portal would'],
  ] as const)('%s, and the portal in dispute: says %s, for %s', async (state, reason, _why) => {
    const film = await out();
    if (state === 'taken down') {
      await db
        .update(content)
        .set({ status: 'archived' })
        .where(eq(content.id, film.contentId));
    }
    const buyer = await person('none');
    await db.insert(purchases).values({
      customerId: buyer,
      courseId: film.courseId,
      organizationId: orgId,
      amountPaidCents: 900,
      currency: 'gbp',
      platformFeeCents: 0,
      organizationFeeCents: 0,
      creatorPayoutCents: 900,
      stripePaymentIntentId: `pi_${randomUUID()}`,
      status: 'completed',
      purchasedAt: new Date(),
      disputedAt: new Date(),
    });
    try {
      await expect(
        access.getStreamingUrl(buyer, {
          contentId: film.contentId,
          expirySeconds: 600,
        })
      ).rejects.toMatchObject({ context: { reason } });
    } finally {
      await db.delete(purchases).where(eq(purchases.customerId, buyer));
    }
  });
});

it('a reading for the team is refused to a member of its portal, as a film is', async () => {
  const { stageId } = await portal();
  const member = await person();
  for (const contentType of ['written', 'video'] as const) {
    const contentId = await practice(stageId, {
      contentType,
      isFree: false,
      isTeamOnly: true,
    });
    const ask = { contentId, expirySeconds: 600 };
    // The reason is what the practice's own page is told by.
    await expect(access.getStreamingUrl(member, ask)).rejects.toMatchObject({
      context: { reason: 'team_only' },
    });
    const team = await person('none');
    await db.insert(organizationMemberships).values({
      organizationId: orgId,
      userId: team,
      role: 'creator',
      status: 'active',
    });
    await expect(access.getStreamingUrl(team, ask)).resolves.toBeDefined();
  }
});

describe.each(KINDS.slice(0, 2))('one that was %s', (...kind) => {
  it('never out, or deleted: shut in its portal too', async () => {
    const member = await person();
    const draft = await filmIn(kind, { status: 'draft', publishedAt: null });
    expect(await doors(member, draft)).toEqual(SHUT);

    const deleted = await filmIn(kind);
    await db
      .update(content)
      .set({ status: 'draft', deletedAt: new Date() })
      .where(eq(content.id, deleted.contentId));
    expect(await doors(member, deleted)).toEqual({
      ...SHUT,
      film: 'not found',
    });
  });

  it('its stage or its portal gone: shut', async () => {
    const member = await person();
    const noStage = await filmIn(kind);
    await takeDown(noStage);
    await db
      .update(courseStages)
      .set({ deletedAt: new Date() })
      .where(eq(courseStages.id, noStage.stageId));
    expect(await doors(member, noStage)).toEqual(SHUT);

    const noPortal = await filmIn(kind);
    await takeDown(noPortal);
    await db
      .update(courses)
      .set({ deletedAt: new Date() })
      .where(eq(courses.id, noPortal.courseId));
    expect(await doors(member, noPortal)).toEqual(SHUT);
  });

  it('a dispute that pauses the membership is why it is shut', async () => {
    const film = await filmIn(kind);
    const member = await person();
    await takeDown(film);
    await db
      .update(subscriptions)
      .set({ disputedAt: new Date() })
      .where(eq(subscriptions.userId, member));
    expect(await doors(member, film)).toEqual(SHUT);
    await expect(
      access.getStreamingUrl(member, {
        contentId: film.contentId,
        expirySeconds: 600,
      })
    ).rejects.toMatchObject({ context: { reason: 'subscription_dispute' } });
  });

  it('is in no list, no search and no topic, for a member in its portal too', async () => {
    const word = `Marrowbone${Date.now()}`;
    const film = await filmIn(kind, { title: word });
    await page(film.courseId);
    const member = await person();
    await journey.enterPortal(member, film.courseId);

    const contents = new ContentService({ db, environment: 'test' });
    const categories = new CategoriesService({ db, environment: 'test' });
    const topic = await categories.create(
      { name: word },
      { creatorId: creator, organizationId: orgId }
    );
    await db
      .insert(contentCategories)
      .values({ contentId: film.contentId, categoryId: topic.id });
    await access.saveItem(member, film.contentId);
    await access.savePlaybackProgress(member, {
      contentId: film.contentId,
      positionSeconds: 30,
      durationSeconds: 120,
      completed: false,
    });

    const listed = { orgId, page: 1, limit: 100, sort: 'newest' } as const;
    const has = (items: { id: string }[]) =>
      items.some((item) => item.id === film.contentId);
    const everywhere = async () => ({
      catalogue: has((await contents.listPublic(listed)).items),
      itsAddress: has(
        (await contents.listPublic({ ...listed, slug: film.slug })).items
      ),
      search: has(
        (await contents.listPublic({ ...listed, search: word })).items
      ),
      topic: has(
        (await contents.listPublic({ ...listed, category: topic.slug })).items
      ),
      topics: (await categories.listPublicForOrg(orgId)).some(
        (t) => t.id === topic.id
      ),
      saved: has(
        (
          await access.listSavedItems(member, { page: 1, limit: 100 })
        ).items.map((item) => item.content)
      ),
      library: has(
        (
          await access.listUserLibrary(member, {
            page: 1,
            limit: 100,
            filter: 'all',
            sortBy: 'recent',
            contentType: 'all',
            accessType: 'all',
            search: '',
          })
        ).items.map((item) => item.content)
      ),
    });

    // While it is out, every one of them has it: so each can say no.
    expect(await everywhere()).toEqual({
      catalogue: true,
      itsAddress: true,
      search: true,
      topic: true,
      topics: true,
      saved: true,
      library: true,
    });
    await takeDown(film);
    expect(await everywhere()).toEqual({
      catalogue: false,
      itsAddress: false,
      search: false,
      topic: false,
      topics: false,
      saved: false,
      library: false,
    });
    expect(await access.canView(member, film.contentId)).toBe(true);
  });
});
