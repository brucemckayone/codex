/**
 * A practice's words follow its own access rule. Everybody in a portal can open
 * its page; a practice for the team is on that path and opens to the team
 * only, a reading as much as a film: the page says so, and carries no words.
 * Every other reading opens to whoever the portal is open to.
 *
 * The route, its services and the decision are the real ones, over a real
 * database. Every row hangs off this file's own organisation and people.
 */
import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { AccessRevocation } from '@codex/access';
import { createDbClient, eq, inArray, schema } from '@codex/database';
import type { Bindings } from '@codex/shared-types';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import journeys from '../journeys';

// Many small writes to a database over HTTP, on a slow machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const bindings = env as unknown as Bindings;
const db = createDbClient(bindings);
const run = crypto.randomUUID().slice(0, 8);
const id = (name: string) => `words-${name}-${run}`;
const DAY = 86_400_000;

const people = {
  creator: id('creator'),
  member: id('member'),
  buyer: id('buyer'),
  team: id('team'),
  revoked: id('revoked'),
};
let orgId = '';
let courseId = '';

/** The words of a reading, so that an answer can be searched for them. */
const wordsOf = (slug: string) => `The words of ${slug}`;

const READINGS = {
  team: { isFree: false, isTeamOnly: true },
  followers: { isFree: false, isFollowerGated: true },
  // Taken down after it was out: it stays on the path.
  'taken-down': { isFree: true, status: 'draft' },
  free: { isFree: true },
};
type Reading = keyof typeof READINGS;

function one<T>(rows: T[]): T {
  const [row] = rows;
  if (!row) throw new Error('nothing was inserted');
  return row;
}

beforeAll(async () => {
  await db.insert(schema.users).values(
    Object.values(people).map((person) => ({
      id: person,
      name: person,
      email: `${person}@example.test`,
    }))
  );
  orgId = one(
    await db
      .insert(schema.organizations)
      .values({ name: 'Words', slug: id('org') })
      .returning()
  ).id;
  const tierId = one(
    await db
      .insert(schema.subscriptionTiers)
      .values({
        organizationId: orgId,
        name: 'Inside',
        sortOrder: 1,
        priceMonthly: 500,
        priceAnnual: 5000,
      })
      .returning()
  ).id;
  courseId = one(
    await db
      .insert(schema.courses)
      .values({
        organizationId: orgId,
        creatorId: people.creator,
        slug: id('portal'),
        title: 'A portal',
        status: 'published',
        publishedAt: new Date(),
      })
      .returning()
  ).id;
  await db
    .insert(schema.courseTierAccess)
    .values({ courseId, tierId, organizationId: orgId });
  const stageId = one(
    await db
      .insert(schema.courseStages)
      .values({ courseId, name: 'Arriving', sortOrder: 0 })
      .returning()
  ).id;
  for (const [slug, rule] of Object.entries(READINGS)) {
    const contentId = one(
      await db
        .insert(schema.content)
        .values({
          creatorId: people.creator,
          organizationId: orgId,
          title: slug,
          slug,
          contentType: 'written',
          contentBody: wordsOf(slug),
          status: 'published',
          publishedAt: new Date(Date.now() - DAY),
          ...rule,
        })
        .returning()
    ).id;
    await db.insert(schema.stagePractices).values({ stageId, contentId });
  }

  // In through the membership: the member, one of the team, and one whose
  // access was revoked a moment ago.
  for (const userId of [people.member, people.team, people.revoked]) {
    await db.insert(schema.subscriptions).values({
      userId,
      organizationId: orgId,
      tierId,
      stripeSubscriptionId: `sub_${userId}`,
      stripeCustomerId: `cus_${userId}`,
      status: 'active',
      billingInterval: 'month',
      currentPeriodStart: new Date(Date.now() - DAY),
      currentPeriodEnd: new Date(Date.now() + 10 * DAY),
      amountCents: 500,
      platformFeeCents: 50,
      organizationFeeCents: 50,
      creatorPayoutCents: 400,
    });
  }
  await db.insert(schema.organizationMemberships).values({
    organizationId: orgId,
    userId: people.team,
    role: 'creator',
    status: 'active',
  });
  // In because they bought it, and following nobody.
  await db.insert(schema.entitlements).values({
    userId: people.buyer,
    organizationId: orgId,
    courseId,
    source: 'course_purchase',
  });
});

afterAll(async () => {
  const mine = eq(schema.subscriptions.organizationId, orgId);
  await db.delete(schema.subscriptions).where(mine);
  await db
    .delete(schema.entitlements)
    .where(eq(schema.entitlements.organizationId, orgId));
  await db
    .delete(schema.courses)
    .where(eq(schema.courses.organizationId, orgId));
  await db
    .delete(schema.content)
    .where(eq(schema.content.organizationId, orgId));
  await db
    .delete(schema.subscriptionTiers)
    .where(eq(schema.subscriptionTiers.organizationId, orgId));
  await db
    .delete(schema.organizations)
    .where(eq(schema.organizations.id, orgId));
  await db
    .delete(schema.users)
    .where(inArray(schema.users.id, Object.values(people)));
});

/** Where the worker keeps whose access was revoked. */
function revocations() {
  const kv = bindings.CACHE_KV;
  if (!kv) throw new Error('CACHE_KV is not bound');
  return kv;
}

/** Open a reading in the portal as this person. */
async function open(reading: Reading, userId: string) {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    c.set('user', { id: userId, email: `${userId}@example.test` });
    c.set('session', { id: `session-${userId}`, userId });
    await next();
  });
  app.route('/api/journeys', journeys);
  const ec = createExecutionContext();
  const response = await app.fetch(
    new Request(
      `http://content-api.test/api/journeys/courses/${courseId}/practices/${reading}`
    ),
    env,
    ec
  );
  const text = await response.text();
  await waitOnExecutionContext(ec);
  return {
    status: response.status,
    text,
    read: text.includes(wordsOf(reading)),
  };
}

describe('a reading for the team, on the path of a portal', () => {
  it.each([
    'member',
    'buyer',
  ] as const)('is shut to a %s: its name, and not its words', async (who) => {
    const answer = await open('team', people[who]);
    expect(answer).toMatchObject({ status: 200, read: false });
    expect(JSON.parse(answer.text).data).toMatchObject({
      shut: 'team',
      practice: { title: 'team' },
      body: null,
      bodyHtml: null,
      streamingUrl: null,
    });
  });

  it('opens to the team', async () => {
    expect(await open('team', people.team)).toMatchObject({
      status: 200,
      read: true,
    });
  });
});

describe('every other reading on the path opens', () => {
  it.each([
    ['free', 'member'],
    ['followers', 'member'],
    ['followers', 'buyer'],
    ['taken-down', 'member'],
    ['taken-down', 'buyer'],
  ] as const)('%s, to a %s', async (reading, who) => {
    expect(await open(reading, people[who])).toMatchObject({
      status: 200,
      read: true,
    });
  });
});

describe('somebody whose access was just revoked', () => {
  beforeAll(async () => {
    await new AccessRevocation(revocations()).revoke(
      people.revoked,
      orgId,
      'payment_failed'
    );
  });

  it.each([
    'team',
    'followers',
    'taken-down',
    'free',
  ] as const)('is refused a reading as they are a film: %s', async (reading) => {
    expect(await open(reading, people.revoked)).toMatchObject({
      status: 403,
      read: false,
    });
  });
});
