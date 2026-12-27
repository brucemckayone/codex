/**
 * ContentAccessService.savePlaybackProgress — access gate tests.
 *
 * Covers "Playback progress" in docs/payments/access.md:
 * the progress-save path MUST reject users without current access OR
 * with a revocation key present, before touching videoPlayback.
 *
 * Strategy: stub `this.db` with just enough shape to exercise the two
 * gates without a real Postgres/Neon dependency. The access-decision
 * queries (content row, subscriptions, memberships, followers) all flow
 * through `db.query.<table>.findFirst` and `purchaseService.verifyPurchase`,
 * so we intercept those with vitest mocks and assert the gate outcomes.
 *
 * Per feedback_security_deep_test: positive and negative paths both
 * required — this suite covers:
 *   1. Positive — active user saves progress → write runs
 *   2. Negative: cancelled — no active subscription → ForbiddenError
 *   3. Negative: revoked — revocation key present → ForbiddenError
 *   4. Negative: expired — currentPeriodEnd in past → ForbiddenError
 *   5. Boundary: revocation set AND no DB access → each gate can trigger
 *      independently (two sub-tests, one isolating each path)
 */

import type { KVNamespace } from '@cloudflare/workers-types';
import { courseEnrollments, videoPlayback } from '@codex/database/schema';
import { ObservabilityClient } from '@codex/observability';
import type { PurchaseService } from '@codex/purchase';
import {
  BaseService as _BaseService,
  ForbiddenError,
  NotFoundError,
  type ServiceConfig,
} from '@codex/service-errors';
import type { SavePlaybackProgressInput } from '@codex/validation';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessRevocation, type Revocation } from '../access-revocation';
import { ContentAccessService } from '../ContentAccessService';

// Silence the BaseService import-lint; it's used transitively by the service.
void _BaseService;

// ─── Mock shapes ──────────────────────────────────────────────────────

type FindFirstFn = ReturnType<typeof vi.fn>;

interface QueryMocks {
  content: { findFirst: FindFirstFn };
  organizationMemberships: { findFirst: FindFirstFn };
  organizationFollowers: { findFirst: FindFirstFn };
  subscriptions: { findFirst: FindFirstFn };
  subscriptionTiers: { findFirst: FindFirstFn };
}

interface InsertSpy {
  values: ReturnType<typeof vi.fn>;
  onConflictDoUpdate: ReturnType<typeof vi.fn>;
  returning: ReturnType<typeof vi.fn>;
}

/** Where the piece is after the save, as the row the upsert returns. */
const SAVED_ROW = { positionSeconds: 100, completed: false, restarts: 0 };

interface StubDb {
  mocks: QueryMocks;
  insert: ReturnType<typeof vi.fn>;
  insertSpy: InsertSpy;
  /** `.update(table).set(...).where(...)`: the portal-activity stamp. */
  update: ReturnType<typeof vi.fn>;
  updateSet: ReturnType<typeof vi.fn>;
}

/**
 * Chainable empty `.select()` stub. The collapsed resolver (Codex-2pryk.2.3)
 * reads the `entitlements` / course tables via `db.select(...).from(...)` on the
 * tier/paid deny paths; this mock seeds no such rows, so every additive read
 * resolves to [] and the access-gate OUTCOME (deny → ForbiddenError) is
 * unchanged.
 */
function emptySelect() {
  const builder = {
    from: () => builder,
    innerJoin: () => builder,
    leftJoin: () => builder,
    where: () => builder,
    limit: () => builder,
    // biome-ignore lint/suspicious/noThenProperty: intentional thenable — mimics Drizzle's awaitable query builder so `await db.select()...` resolves to [].
    then: (resolve: (rows: never[]) => unknown) => resolve([]),
  };
  return builder;
}

function createStubDb(): StubDb {
  const mocks: QueryMocks = {
    content: { findFirst: vi.fn() },
    organizationMemberships: { findFirst: vi.fn() },
    organizationFollowers: { findFirst: vi.fn() },
    subscriptions: { findFirst: vi.fn() },
    subscriptionTiers: { findFirst: vi.fn() },
  };

  // `.insert(table).values(...).onConflictDoUpdate(...).returning()` —
  // chainable, but we only need to know it was invoked, and what it wrote.
  const returning = vi.fn(async () => [SAVED_ROW]);
  const onConflictDoUpdate = vi.fn(() => ({ returning }));
  const values = vi.fn(() => ({ onConflictDoUpdate }));
  const insert = vi.fn(() => ({ values }));

  const updateSet = vi.fn(() => ({ where: vi.fn(async () => undefined) }));
  const update = vi.fn(() => ({ set: updateSet }));

  return {
    mocks,
    insert,
    insertSpy: { values, onConflictDoUpdate, returning },
    update,
    updateSet,
  };
}

type ServiceDb = ServiceConfig['db'];

function buildService(stub: StubDb, revocation?: AccessRevocation) {
  const dbForService = {
    query: stub.mocks,
    insert: stub.insert,
    select: emptySelect,
    selectDistinct: emptySelect,
    update: stub.update,
  } as unknown as ServiceDb;

  const verifyPurchase = vi.fn(async () => false);
  const purchaseService = {
    verifyPurchase,
  } as unknown as PurchaseService;

  const service = new ContentAccessService({
    db: dbForService,
    environment: 'test',
    r2: { generateSignedUrl: vi.fn(), getObjectText: vi.fn() },
    purchaseService,
    revocation,
  });

  return { service, verifyPurchase };
}

function createStubKv(initial: Record<string, string> = {}): {
  kv: KVNamespace;
  store: Map<string, string>;
  get: ReturnType<typeof vi.fn>;
} {
  const store = new Map<string, string>(Object.entries(initial));
  const get = vi.fn(async (key: string) => store.get(key) ?? null);
  const put = vi.fn(async (key: string, value: string) => {
    store.set(key, value);
  });
  const del = vi.fn(async (key: string) => {
    store.delete(key);
  });
  const kv = { get, put, delete: del } as unknown as KVNamespace;
  return { kv, store, get };
}

// ─── Fixtures ─────────────────────────────────────────────────────────

const userId = 'user_abc';
const orgId = 'org_xyz';
const contentId = 'content_123';
const revocationKey = `revoked:user:${userId}:${orgId}`;

// Subscriber-gated: the plan-access switch is on (Codex-2hxff.91). Whether the
// subscriber's plan is ticked is decided inside the one subscriptions read, so
// the stub's answer to that read is the verdict.
const subscribersContent = {
  id: contentId,
  organizationId: orgId,
  isFree: false,
  isPurchasable: false,
  priceCents: null,
  isTierGated: true,
  status: 'published',
  isFollowerGated: false,
  isTeamOnly: false,
};

const progressInput: SavePlaybackProgressInput = {
  contentId,
  positionSeconds: 42,
  durationSeconds: 600,
  completed: false,
};

const activeSub = {
  userId,
  organizationId: orgId,
  status: 'active',
  currentPeriodEnd: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
};

// ─── Tests ────────────────────────────────────────────────────────────

describe('ContentAccessService.savePlaybackProgress — access gate', () => {
  let stub: StubDb;

  beforeEach(() => {
    stub = createStubDb();
  });

  it('allows a user with an active subscription to save progress', async () => {
    // content row — subscriber-gated, in org
    stub.mocks.content.findFirst.mockResolvedValue(subscribersContent);
    // an active subscription on a ticked plan exists, so access is granted.
    stub.mocks.subscriptions.findFirst.mockResolvedValue(activeSub);

    const { service } = buildService(stub);

    await expect(
      service.savePlaybackProgress(userId, progressInput)
    ).resolves.toEqual({ kept: true, ...SAVED_ROW });

    // The upsert must run exactly once — access gate passed.
    expect(stub.insert).toHaveBeenCalledTimes(1);
    expect(stub.insertSpy.values).toHaveBeenCalledTimes(1);
    expect(stub.insertSpy.onConflictDoUpdate).toHaveBeenCalledTimes(1);
  });

  it("stamps the person's portal activity with a save that passes (Codex-zuied)", async () => {
    stub.mocks.content.findFirst.mockResolvedValue(subscribersContent);
    stub.mocks.subscriptions.findFirst.mockResolvedValue(activeSub);

    const { service } = buildService(stub);
    await service.savePlaybackProgress(userId, progressInput);

    // One UPDATE on the enrollments, whatever portal the piece is in: the
    // portals are its subquery, so a piece in none matches no row.
    expect(stub.update).toHaveBeenCalledTimes(1);
    expect(stub.update).toHaveBeenCalledWith(courseEnrollments);
    expect(stub.updateSet).toHaveBeenCalledWith({
      lastActivityAt: expect.any(Date),
    });
  });

  it('keeps the save when the portal activity stamp fails, and logs it (Codex-zuied)', async () => {
    stub.mocks.content.findFirst.mockResolvedValue(subscribersContent);
    stub.mocks.subscriptions.findFirst.mockResolvedValue(activeSub);
    // The stamp only orders the person's portals: its failure must not fail
    // the save of their progress.
    stub.updateSet.mockReturnValueOnce({
      where: vi.fn(async () => {
        throw new Error('lock timeout');
      }),
    });
    const logged = vi.spyOn(ObservabilityClient.prototype, 'error');

    const { service } = buildService(stub);
    await expect(
      service.savePlaybackProgress(userId, progressInput)
    ).resolves.toEqual({ kept: true, ...SAVED_ROW });

    expect(stub.insertSpy.onConflictDoUpdate).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith(
      'Portal activity stamp failed',
      expect.objectContaining({
        contentId: progressInput.contentId,
        error: 'lock timeout',
      })
    );
    logged.mockRestore();
  });

  it('clears a removal from Continue: playing it again brings it back (Codex-4mxee.3.3)', async () => {
    stub.mocks.content.findFirst.mockResolvedValue(subscribersContent);
    stub.mocks.subscriptions.findFirst.mockResolvedValue(activeSub);

    const { service } = buildService(stub);
    await service.savePlaybackProgress(userId, progressInput);

    expect(stub.insertSpy.onConflictDoUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        set: expect.objectContaining({ dismissedAt: null }),
      })
    );
  });

  it('still fails a save whose progress write fails', async () => {
    stub.mocks.content.findFirst.mockResolvedValue(subscribersContent);
    stub.mocks.subscriptions.findFirst.mockResolvedValue(activeSub);
    stub.insertSpy.returning.mockRejectedValueOnce(
      new Error('connection lost')
    );

    const { service } = buildService(stub);
    await expect(
      service.savePlaybackProgress(userId, progressInput)
    ).rejects.toThrow('connection lost');
  });

  it('rejects a cancelled user (no active subscription, no purchase)', async () => {
    stub.mocks.content.findFirst.mockResolvedValue(subscribersContent);
    // No active subscription row returned — user cancelled and it's lapsed.
    stub.mocks.subscriptions.findFirst.mockResolvedValue(undefined);
    // No management membership either.
    stub.mocks.organizationMemberships.findFirst.mockResolvedValue(undefined);

    const { service, verifyPurchase } = buildService(stub);
    verifyPurchase.mockResolvedValue(false);

    await expect(
      service.savePlaybackProgress(userId, progressInput)
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Upsert must NOT run — the gate short-circuits before the DB write.
    expect(stub.insert).not.toHaveBeenCalled();
    // Nor the portal-activity stamp: a refused save is no activity.
    expect(stub.update).not.toHaveBeenCalled();
  });

  it('rejects when a revocation key is present (even with a live sub record)', async () => {
    // Write a revocation key BEFORE the save.
    const revocationPayload: Revocation = {
      revokedAt: new Date().toISOString(),
      reason: 'refund',
    };
    const { kv } = createStubKv({
      [revocationKey]: JSON.stringify(revocationPayload),
    });
    const revocation = new AccessRevocation(kv);

    // Content row for the orgId lookup at top of savePlaybackProgress.
    stub.mocks.content.findFirst.mockResolvedValue({ organizationId: orgId });

    const { service } = buildService(stub, revocation);

    const err = await service
      .savePlaybackProgress(userId, progressInput)
      .catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ForbiddenError);
    expect((err as ForbiddenError).message).toBe('Access revoked');
    expect((err as ForbiddenError).context).toMatchObject({
      reason: 'refund',
      contentId,
      organizationId: orgId,
    });

    // DB access check never runs because revocation short-circuits first.
    expect(stub.insert).not.toHaveBeenCalled();
  });

  it('rejects when subscription.currentPeriodEnd is in the past (expired)', async () => {
    stub.mocks.content.findFirst.mockResolvedValue(subscribersContent);
    // The SQL WHERE clause filters out subscriptions with
    // currentPeriodEnd <= now(); simulate that by returning undefined
    // (the DB returns no row matching the live-period predicate).
    stub.mocks.subscriptions.findFirst.mockResolvedValue(undefined);
    stub.mocks.organizationMemberships.findFirst.mockResolvedValue(undefined);

    const { service, verifyPurchase } = buildService(stub);
    verifyPurchase.mockResolvedValue(false);

    await expect(
      service.savePlaybackProgress(userId, progressInput)
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(stub.insert).not.toHaveBeenCalled();
  });

  describe('boundary — revocation + DB access are independent gates', () => {
    it('revocation alone triggers rejection (DB would grant access)', async () => {
      // DB would grant: active subscription present. Revocation still wins.
      const { kv } = createStubKv({
        [revocationKey]: JSON.stringify({
          revokedAt: new Date().toISOString(),
          reason: 'subscription_deleted',
        } satisfies Revocation),
      });
      const revocation = new AccessRevocation(kv);

      stub.mocks.content.findFirst.mockResolvedValue({
        organizationId: orgId,
      });
      stub.mocks.subscriptions.findFirst.mockResolvedValue(activeSub);

      const { service } = buildService(stub, revocation);

      await expect(
        service.savePlaybackProgress(userId, progressInput)
      ).rejects.toBeInstanceOf(ForbiddenError);

      expect(stub.insert).not.toHaveBeenCalled();
    });

    it('DB access denial alone triggers rejection (no revocation set)', async () => {
      // No revocation helper wired — simulate KV unavailable.
      stub.mocks.content.findFirst.mockResolvedValue(subscribersContent);
      stub.mocks.subscriptions.findFirst.mockResolvedValue(undefined);
      stub.mocks.organizationMemberships.findFirst.mockResolvedValue(undefined);

      const { service, verifyPurchase } = buildService(stub /* no rev */);
      verifyPurchase.mockResolvedValue(false);

      await expect(
        service.savePlaybackProgress(userId, progressInput)
      ).rejects.toBeInstanceOf(ForbiddenError);

      expect(stub.insert).not.toHaveBeenCalled();
    });
  });

  describe('follower-only content — subscribers ⊇ followers hierarchy (Codex-xybr3)', () => {
    // The access hierarchy was inverted in Codex-xybr3: an active
    // subscription to the content's org now grants followers-only access
    // without needing a follower row. The follower row remains as a
    // fallback so ex-subscribers (cancelled) who are still following
    // continue to see the content.
    const followersContent = {
      id: contentId,
      organizationId: orgId,
      isFree: false,
      isPurchasable: false,
      priceCents: null,
      isTierGated: false,
      status: 'published',
      isFollowerGated: true,
      isTeamOnly: false,
    };

    it('allows a subscriber who has NOT followed the org (new grant path)', async () => {
      stub.mocks.content.findFirst.mockResolvedValue(followersContent);
      // User has an active subscription…
      stub.mocks.subscriptions.findFirst.mockResolvedValue(activeSub);
      // …but has never followed the org.
      stub.mocks.organizationFollowers.findFirst.mockResolvedValue(undefined);
      // …and isn't in management either.
      stub.mocks.organizationMemberships.findFirst.mockResolvedValue(undefined);

      const { service } = buildService(stub);

      await expect(
        service.savePlaybackProgress(userId, progressInput)
      ).resolves.toEqual({ kept: true, ...SAVED_ROW });

      // Upsert ran — subscription alone now grants followers-only access.
      expect(stub.insert).toHaveBeenCalledTimes(1);
    });

    it('allows a subscriber who IS also a follower (follower fallback still works)', async () => {
      stub.mocks.content.findFirst.mockResolvedValue(followersContent);
      // Follower lookup hits — the primary gate. Subscription state is
      // irrelevant once the follower check passes.
      stub.mocks.organizationFollowers.findFirst.mockResolvedValue({
        id: 'follower_row',
      });

      const { service } = buildService(stub);

      await expect(
        service.savePlaybackProgress(userId, progressInput)
      ).resolves.toEqual({ kept: true, ...SAVED_ROW });

      expect(stub.insert).toHaveBeenCalledTimes(1);
    });

    it('rejects a non-subscriber, non-follower, non-management user', async () => {
      stub.mocks.content.findFirst.mockResolvedValue(followersContent);
      // No subscription, no follower row, no membership.
      stub.mocks.subscriptions.findFirst.mockResolvedValue(undefined);
      stub.mocks.organizationFollowers.findFirst.mockResolvedValue(undefined);
      stub.mocks.organizationMemberships.findFirst.mockResolvedValue(undefined);

      const { service } = buildService(stub);

      await expect(
        service.savePlaybackProgress(userId, progressInput)
      ).rejects.toBeInstanceOf(ForbiddenError);

      expect(stub.insert).not.toHaveBeenCalled();
    });
  });
});

// ─── Removed from Continue (Codex-4mxee.3.3) ──────────────────────────

describe('ContentAccessService.dismissFromContinue', () => {
  /** `.update(table).set(values).where(cond).returning(cols)` → `rows`. */
  function stubDismiss(rows: Array<{ id: string }>) {
    const stub = createStubDb();
    const returning = vi.fn(async () => rows);
    const where = vi.fn((_cond: SQL) => ({ returning }));
    const set = vi.fn((_values: Record<string, unknown>) => ({ where }));
    stub.update = vi.fn(() => ({ set }));
    const { service } = buildService(stub);
    return { stub, service, set, where };
  }

  it("stamps the removal on the person's own row, keeping updatedAt as last played", async () => {
    const { stub, service, set, where } = stubDismiss([{ id: 'row_1' }]);

    await expect(
      service.dismissFromContinue(userId, contentId)
    ).resolves.toBeUndefined();

    expect(stub.update).toHaveBeenCalledWith(videoPlayback);
    const values = set.mock.calls[0]?.[0];
    expect(values?.dismissedAt).toBeInstanceOf(Date);
    // Written back as itself, never now: a removal is not a play.
    const kept = new PgDialect().sqlToQuery(values?.updatedAt as SQL);
    expect(kept.sql).toBe('"video_playback"."updated_at"');

    // Scoped to THIS person's row of THIS piece.
    const scope = new PgDialect().sqlToQuery(where.mock.calls[0]?.[0] as SQL);
    expect(scope.sql).toBe(
      '("video_playback"."user_id" = $1 and "video_playback"."content_id" = $2)'
    );
    expect(scope.params).toEqual([userId, contentId]);
  });

  it('is a NotFoundError when the person has no progress on the piece', async () => {
    const { service } = stubDismiss([]);

    await expect(
      service.dismissFromContinue(userId, contentId)
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('asks no access question: it only hides the person their own row', async () => {
    const { stub, service } = stubDismiss([{ id: 'row_1' }]);

    await service.dismissFromContinue(userId, contentId);

    expect(stub.mocks.content.findFirst).not.toHaveBeenCalled();
    expect(stub.insert).not.toHaveBeenCalled();
  });
});
