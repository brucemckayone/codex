/**
 * One fixed world of portals, pieces and people, for asking every reader of a
 * portal's practice list the same questions before and after a change.
 *
 * Every id, date and address comes from a name, so the same world gives the
 * same answers to the letter on any database and any day. `space` keeps two
 * packages that ask at once on one database apart.
 *
 * Reached as `@codex/test-utils/portal-readers-world`.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import {
  content,
  contentTierAccess,
  courseEnrollments,
  courseStages,
  courseSubscriptionPlans,
  courseSubscriptions,
  courses,
  courseTierAccess,
  entitlements,
  landingPages,
  mediaItems,
  organizationFollowers,
  organizationMemberships,
  organizations,
  practiceCompletions,
  purchases,
  stagePractices,
  subscriptions,
  subscriptionTiers,
  users,
} from '@codex/database/schema';
import { inArray } from 'drizzle-orm';
import type { Database } from './database';
import { createTestContentInput } from './factories';
import { createTestSubscriptionInput } from './subscription-factories';

/** The day everything was made, and the days after it. */
const day = (n: number) => new Date(Date.UTC(2026, 0, n, 12));
const FAR = new Date(Date.UTC(2099, 0, 1));

/** How each person holds a portal, or doesn't. */
export const PEOPLE = [
  'creator',
  'team',
  'bought',
  'boughtAndMember',
  'boughtRefunded',
  'given',
  'monthly',
  'monthlyRanOut',
  'monthlyDisputed',
  'member',
  'memberNotIn',
  'memberOfOther',
  'memberEnded',
  'memberDisputed',
  'follower',
  'boughtPieces',
  'givenPieces',
  'finished',
  'nobody',
] as const;
export type Person = (typeof PEOPLE)[number];

/** Every kind of piece there is, by how it opens and where it stands. */
export const PIECES = [
  'free',
  'paid',
  'members',
  'followers',
  'team',
  'only',
  'written',
  'recording',
  'draft',
  'withdrawn',
  'gone',
  'inTwoPortals',
  'inDeletedStage',
  'inNoPortal',
] as const;
export type Piece = (typeof PIECES)[number];

export const PORTALS = [
  'live',
  'second',
  'takenDown',
  'creatorLeft',
  'deleted',
  'neverOut',
  'empty',
] as const;
export type Portal = (typeof PORTALS)[number];

/** Each portal's stages, in order, and what each holds. */
const PATHS: Record<Portal, Record<string, readonly Piece[]>> = {
  live: {
    one: ['free', 'paid', 'members', 'written'],
    two: ['followers', 'team', 'only', 'recording'],
    three: ['draft', 'withdrawn', 'gone', 'inTwoPortals', 'free'],
    dropped: ['inDeletedStage'],
  },
  second: { one: ['inTwoPortals', 'only', 'paid'] },
  takenDown: { one: ['paid', 'only', 'followers'], two: [] },
  creatorLeft: { one: ['members', 'recording'] },
  deleted: { one: ['paid', 'followers', 'only'] },
  neverOut: { one: ['paid', 'free'] },
  empty: {},
};

/** Who holds every portal by a stored grant, and how it stands. */
const GRANTS: Partial<
  Record<Person, { source: string; revoked?: true; expires?: Date }>
> = {
  bought: { source: 'course_purchase' },
  boughtAndMember: { source: 'course_purchase' },
  finished: { source: 'course_purchase' },
  boughtRefunded: { source: 'course_purchase', revoked: true },
  given: { source: 'grant' },
  monthly: { source: 'course_subscription', expires: FAR },
  monthlyRanOut: { source: 'course_subscription', expires: day(20) },
  monthlyDisputed: { source: 'course_subscription', expires: FAR },
};

const MEMBERS: Partial<
  Record<Person, { tier: 'all' | 'other'; ended?: true; disputed?: true }>
> = {
  boughtAndMember: { tier: 'all' },
  member: { tier: 'all' },
  memberNotIn: { tier: 'all' },
  memberOfOther: { tier: 'other' },
  memberEnded: { tier: 'all', ended: true },
  memberDisputed: { tier: 'all', disputed: true },
};

export async function portalReadersWorld(db: Database, space: string) {
  const names = new Map<string, string>();
  /** The id that belongs to a name, the same on every run. */
  const id = (name: string): string => {
    const hex = createHash('sha256').update(`${space}/${name}`).digest('hex');
    const made = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
    names.set(made, `<${name}>`);
    return made;
  };
  const slug = (name: string) => `${space}-${name.toLowerCase()}`;
  const person = (name: Person) => id(`person ${name}`);
  const piece = (name: Piece) => id(`piece ${name}`);
  const portal = (name: Portal) => id(`portal ${name}`);
  const stage = (of: Portal, name: string) => id(`stage ${of} ${name}`);
  const orgId = id('space');
  const tierAll = id('tier all');
  const tierOther = id('tier other');
  const stamps = { createdAt: day(1), updatedAt: day(1) };

  async function clear() {
    const people = PEOPLE.map(person);
    const portals = PORTALS.map(portal);
    // What hangs off a person, a space or a portal goes with it; the rest first.
    await db
      .delete(courseSubscriptions)
      .where(inArray(courseSubscriptions.userId, people));
    await db.delete(subscriptions).where(inArray(subscriptions.userId, people));
    await db.delete(entitlements).where(inArray(entitlements.userId, people));
    await db.delete(purchases).where(inArray(purchases.customerId, people));
    await db
      .delete(landingPages)
      .where(inArray(landingPages.organizationId, [orgId]));
    await db.delete(courses).where(inArray(courses.id, portals));
    await db.delete(content).where(inArray(content.creatorId, people));
    await db.delete(mediaItems).where(inArray(mediaItems.creatorId, people));
    await db
      .delete(subscriptionTiers)
      .where(inArray(subscriptionTiers.organizationId, [orgId]));
    await db.delete(organizations).where(inArray(organizations.id, [orgId]));
    await db.delete(users).where(inArray(users.id, people));
  }

  await clear();

  await db.insert(users).values(
    PEOPLE.map((name) => ({
      id: person(name),
      name,
      email: `${slug(name)}@readers.test`,
      ...stamps,
    }))
  );
  await db
    .insert(organizations)
    .values({ id: orgId, name: 'Readers', slug: slug('space'), ...stamps });
  await db.insert(organizationMemberships).values(
    (['creator', 'team'] as const).map((name) => ({
      organizationId: orgId,
      userId: person(name),
      role: name === 'creator' ? 'owner' : 'admin',
      status: 'active',
    }))
  );
  await db
    .insert(organizationFollowers)
    .values({ organizationId: orgId, userId: person('follower') });
  await db.insert(subscriptionTiers).values(
    [
      { id: tierAll, name: 'All', sortOrder: 1, monthly: 900 },
      { id: tierOther, name: 'Other', sortOrder: 2, monthly: 1900 },
    ].map(({ monthly, ...tier }) => ({
      ...tier,
      organizationId: orgId,
      priceMonthly: monthly,
      priceAnnual: monthly * 10,
      ...stamps,
    }))
  );

  // ── Pieces ────────────────────────────────────────────────────────────────

  const mediaOf = (name: Piece) => id(`media ${name}`);
  const withMedia = PIECES.filter((name) => name !== 'written');
  await db.insert(mediaItems).values(
    withMedia.map((name, i) => ({
      id: mediaOf(name),
      creatorId: person('creator'),
      title: `media ${name}`,
      mediaType: name === 'recording' ? 'audio' : 'video',
      status: 'ready',
      r2Key: `${space}/originals/${name}`,
      hlsMasterPlaylistKey: `${space}/hls/${name}/master.m3u8`,
      hlsPreviewKey: `${space}/hls/${name}/preview.m3u8`,
      thumbnailKey: `${space}/thumbs/${name}`,
      waveformKey: `${space}/waves/${name}.json`,
      durationSeconds: 300 + i * 60,
      ...stamps,
    }))
  );
  const NOT_FREE = { isFree: false, priceCents: null };
  const kinds: Record<Piece, Partial<typeof content.$inferInsert>> = {
    free: {},
    paid: { isFree: false, isPurchasable: true, priceCents: 1500 },
    members: { ...NOT_FREE, isTierGated: true },
    followers: { ...NOT_FREE, isFollowerGated: true },
    team: { ...NOT_FREE, isTeamOnly: true },
    only: { courseOnly: true },
    written: { contentType: 'written', mediaItemId: null },
    recording: { contentType: 'audio', ...NOT_FREE, isTierGated: true },
    draft: { status: 'draft', publishedAt: null },
    withdrawn: { status: 'archived', ...NOT_FREE, isTierGated: true },
    gone: { deletedAt: day(9) },
    inTwoPortals: { isFree: false, isPurchasable: true, priceCents: 700 },
    inDeletedStage: { ...NOT_FREE, isTierGated: true },
    inNoPortal: { ...NOT_FREE, isTierGated: true },
  };
  await db.insert(content).values(
    PIECES.map((name, i) => ({
      ...createTestContentInput(person('creator'), {
        organizationId: orgId,
        mediaItemId: mediaOf(name),
        status: 'published',
        publishedAt: day(2 + i),
        ...kinds[name],
      }),
      id: piece(name),
      title: `piece ${name}`,
      slug: slug(name),
      ...stamps,
    }))
  );
  await db.insert(contentTierAccess).values(
    PIECES.filter((name) => kinds[name].isTierGated).map((name) => ({
      contentId: piece(name),
      tierId: tierAll,
      organizationId: orgId,
    }))
  );

  // ── Portals ───────────────────────────────────────────────────────────────

  const standing: Record<Portal, Partial<typeof courses.$inferInsert>> = {
    live: {},
    second: {},
    takenDown: { status: 'draft' },
    creatorLeft: { status: 'archived', offSaleAt: day(12) },
    deleted: { deletedAt: day(9) },
    neverOut: { status: 'draft', publishedAt: null },
    empty: {},
  };
  await db.insert(courses).values(
    PORTALS.map((name, i) => ({
      id: portal(name),
      organizationId: orgId,
      creatorId: person('creator'),
      slug: slug(`portal-${name}`),
      title: `portal ${name}`,
      lede: `The line of ${name}`,
      status: 'published',
      publishedAt: day(3 + i),
      priceCents: 4000 + i,
      ...standing[name],
      ...stamps,
    }))
  );
  await db.insert(landingPages).values(
    PORTALS.map((name, i) => ({
      id: id(`page ${name}`),
      organizationId: orgId,
      creatorId: person('creator'),
      pageType: 'course',
      subjectType: 'course',
      subjectId: portal(name),
      slug: slug(`portal-${name}`),
      title: `portal ${name}`,
      status: standing[name].status ?? 'published',
      publishedAt: day(3 + i),
      sortOrder: i,
      deletedAt: standing[name].deletedAt ?? null,
      ...stamps,
    }))
  );
  for (const name of PORTALS) {
    for (const [i, [stageName, holds]] of Object.entries(
      PATHS[name]
    ).entries()) {
      await db.insert(courseStages).values({
        id: stage(name, stageName),
        courseId: portal(name),
        name: `Stage ${stageName}`,
        gloss: `What ${stageName} is about`,
        sortOrder: i,
        deletedAt: stageName === 'dropped' ? day(9) : null,
        ...stamps,
      });
      if (holds.length === 0) continue;
      await db.insert(stagePractices).values(
        holds.map((held, sortOrder) => ({
          stageId: stage(name, stageName),
          contentId: piece(held),
          sortOrder,
        }))
      );
    }
  }
  await db.insert(courseTierAccess).values([
    ...PORTALS.map((name) => ({
      courseId: portal(name),
      tierId: tierAll,
      organizationId: orgId,
    })),
    { courseId: portal('live'), tierId: tierOther, organizationId: orgId },
  ]);
  await db.insert(courseSubscriptionPlans).values(
    PORTALS.map((name) => ({
      id: id(`plan ${name}`),
      courseId: portal(name),
      priceMonthly: 700,
      priceAnnual: 7000,
      ...stamps,
    }))
  );

  // ── People ────────────────────────────────────────────────────────────────

  for (const [name, membership] of Object.entries(MEMBERS)) {
    await db.insert(subscriptions).values(
      createTestSubscriptionInput(
        person(name as Person),
        orgId,
        membership.tier === 'all' ? tierAll : tierOther,
        {
          id: id(`membership ${name}`),
          stripeSubscriptionId: slug(`sub-${name}`),
          stripeCustomerId: slug(`cus-${name}`),
          currentPeriodStart: day(10),
          currentPeriodEnd: membership.ended ? day(20) : FAR,
          disputedAt: membership.disputed ? day(15) : null,
          ...stamps,
        }
      )
    );
  }
  for (const [name, grant] of Object.entries(GRANTS)) {
    const who = person(name as Person);
    const byMonth = grant.source === 'course_subscription';
    if (byMonth) {
      await db.insert(courseSubscriptions).values(
        PORTALS.map((of) => ({
          id: id(`monthly ${name} ${of}`),
          userId: who,
          courseId: portal(of),
          planId: id(`plan ${of}`),
          organizationId: orgId,
          stripeSubscriptionId: slug(`csub-${name}-${of}`),
          stripeCustomerId: slug(`cus-${name}`),
          status: grant.expires === FAR ? 'active' : 'cancelled',
          billingInterval: 'month',
          currentPeriodStart: day(10),
          currentPeriodEnd: grant.expires ?? FAR,
          disputedAt: name === 'monthlyDisputed' ? day(15) : null,
          endedAt: grant.expires === FAR ? null : day(20),
          cancelledAt: grant.expires === FAR ? null : day(20),
          amountCents: 700,
          ...stamps,
        }))
      );
    }
    await db.insert(entitlements).values(
      PORTALS.map((of) => ({
        id: id(`grant ${name} ${of}`),
        userId: who,
        organizationId: orgId,
        courseId: portal(of),
        source: grant.source,
        sourceRef: byMonth ? id(`monthly ${name} ${of}`) : null,
        grantedAt: day(5),
        expiresAt: grant.expires ?? null,
        revokedAt: grant.revoked ? day(8) : null,
      }))
    );
    if (grant.source !== 'course_purchase') continue;
    await db.insert(purchases).values(
      PORTALS.map((of) => ({
        id: id(`purchase ${name} ${of}`),
        customerId: who,
        courseId: portal(of),
        organizationId: orgId,
        amountPaidCents: 4000,
        organizationFeeCents: 0,
        platformFeeCents: 0,
        creatorPayoutCents: 4000,
        stripePaymentIntentId: slug(`pi-${name}-${of}`),
        status: grant.revoked ? 'refunded' : 'completed',
        purchasedAt: day(5),
        ...stamps,
      }))
    );
  }
  const forSale = ['paid', 'inTwoPortals'] as const;
  await db.insert(purchases).values(
    forSale.map((name) => ({
      id: id(`purchase boughtPieces ${name}`),
      customerId: person('boughtPieces'),
      contentId: piece(name),
      organizationId: orgId,
      amountPaidCents: 1500,
      organizationFeeCents: 0,
      platformFeeCents: 0,
      creatorPayoutCents: 1500,
      stripePaymentIntentId: slug(`pi-pieces-${name}`),
      status: 'completed',
      purchasedAt: day(5),
      ...stamps,
    }))
  );
  await db.insert(entitlements).values(
    forSale.map((name) => ({
      id: id(`grant givenPieces ${name}`),
      userId: person('givenPieces'),
      organizationId: orgId,
      contentId: piece(name),
      source: 'grant',
      grantedAt: day(5),
    }))
  );

  // Everybody who holds or held a portal has been in, but for one member.
  const inside = PEOPLE.filter(
    (name) => (GRANTS[name] || MEMBERS[name]) && name !== 'memberNotIn'
  );
  await db.insert(courseEnrollments).values(
    inside.flatMap((name, who) =>
      PORTALS.map((of, i) => ({
        id: id(`in ${name} ${of}`),
        userId: person(name),
        courseId: portal(of),
        source: GRANTS[name]?.source ?? 'tier_subscription',
        enrolledAt: day(6),
        lastActivityAt: day(7 + ((i + who) % PORTALS.length)),
        ...stamps,
      }))
    )
  );
  // Most have done two; one has done all that can be done.
  const ticked: Partial<Record<Person, readonly Piece[]>> = {
    bought: ['free', 'only'],
    monthly: ['paid'],
    member: ['free', 'inTwoPortals'],
    finished: PIECES.filter((name) => name !== 'draft' && name !== 'gone'),
  };
  await db.insert(practiceCompletions).values(
    Object.entries(ticked).flatMap(([name, done]) =>
      done.map((held, i) => ({
        userId: person(name as Person),
        contentId: piece(held),
        source: 'manual',
        completedAt: day(8 + i),
      }))
    )
  );

  /**
   * An answer as it can be written down: names for ids, and `<now>` for a
   * moment of this run. Keys are put in order; lists keep theirs.
   */
  function written(answer: unknown): unknown {
    if (answer === undefined) return null;
    if (answer instanceof Map)
      return written(Object.fromEntries(answer.entries()));
    if (answer instanceof Set) return written([...answer]);
    if (answer instanceof Date) return written(answer.toISOString());
    if (Array.isArray(answer)) return settled(answer.map(written));
    if (answer && typeof answer === 'object') {
      return Object.fromEntries(
        Object.entries(answer)
          .map(([key, value]) => [String(written(key)), written(value)])
          .sort(([a], [b]) => (String(a) < String(b) ? -1 : 1))
      );
    }
    if (typeof answer !== 'string') return answer;
    if (
      /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(answer) &&
      Math.abs(Date.parse(answer) - Date.now()) < 3_600_000
    ) {
      return '<now>';
    }
    return answer.replace(
      /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g,
      (found) => names.get(found) ?? found
    );
  }

  return {
    orgId,
    tierAll,
    tierOther,
    person,
    piece,
    portal,
    stage,
    slug,
    id,
    written,
    clear,
  };
}

/** No monthly plan of these portals, and nobody paying one. */
export async function dropPlansOf(
  db: Database,
  courseIds: string[]
): Promise<void> {
  await db
    .delete(courseSubscriptions)
    .where(inArray(courseSubscriptions.courseId, courseIds));
  await db
    .delete(courseSubscriptionPlans)
    .where(inArray(courseSubscriptionPlans.courseId, courseIds));
}

export type PortalReadersWorld = Awaited<ReturnType<typeof portalReadersWorld>>;

/**
 * Three lists come in whichever order the database likes: somebody's ticks,
 * which are read with none asked for; their courses, by the day they went in;
 * and the studio's portals, by the day they were changed. That day is one for
 * all of them here. By their words, then. Every other list keeps its order.
 */
function settled(list: unknown[]): unknown[] {
  const hasNoOrder = (item: unknown) => {
    if (item === null || typeof item !== 'object') return false;
    return (
      Object.keys(item).sort().join() === 'completedAt,contentId,source' ||
      ('course' in item && 'enrollment' in item && !('stages' in item)) ||
      ('pageType' in item && 'enrolledCount' in item)
    );
  };
  if (!list.every(hasNoOrder)) return list;
  return [...list].sort((a, b) =>
    JSON.stringify(a) < JSON.stringify(b) ? -1 : 1
  );
}

/** {@link settled} through a whole answer. */
const settle = (answer: unknown): unknown => {
  if (Array.isArray(answer)) return settled(answer.map(settle));
  if (answer === null || typeof answer !== 'object') return answer;
  return Object.fromEntries(
    Object.entries(answer).map(([key, value]) => [key, settle(value)])
  );
};

export type Answers = Record<string, unknown>;

/** Ask one question of many, a few at a time, each under its own name. */
export async function askEach<T extends string>(
  names: readonly T[],
  ask: (name: T) => Promise<unknown>
): Promise<Answers> {
  const answers: Answers = {};
  for (let i = 0; i < names.length; i += 5) {
    await Promise.all(
      names.slice(i, i + 5).map(async (name) => {
        answers[name] = await ask(name);
      })
    );
  }
  return answers;
}

/** Of these, the ones a yes was given to: short enough to read. */
export async function askWhich<T extends string>(
  names: readonly T[],
  ask: (name: T) => Promise<boolean>
): Promise<string[]> {
  const answers = await askEach(names, ask);
  return names.filter((name) => answers[name]);
}

/**
 * The answers written down before a change, to hold today's to. They are not a
 * snapshot to refresh: a line that differs is something that opened, or
 * closed, or was counted differently, for somebody who did nothing. To write
 * them again, on purpose: WRITE_PORTAL_ANSWERS=1.
 */
export function answersBefore(file: URL, now: unknown): unknown {
  if (process.env.WRITE_PORTAL_ANSWERS) {
    writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`);
  }
  return settle(JSON.parse(readFileSync(file, 'utf8')));
}
