/** The portal maker's service, and a document to give it. */
import {
  organizationMemberships,
  stripeConnectAccounts,
} from '@codex/database/schema';
import { OrphanedFileService } from '@codex/image-processing';
import type { PortalDoc, PortalDocStage } from '@codex/shared-types';
import type { Database, TestTx } from '@codex/test-utils';
import type { PortalReadersWorld } from '@codex/test-utils/portal-readers-world';
import { and, eq } from 'drizzle-orm';
import { emptyDocument } from '../../portal-maker/document';
import { PortalMakerService } from '../../portal-maker/portal-maker-service';

export const PICTURES = 'https://pictures.test';
export const FEE = { percent: 1000, least: 25 };

export const makerOn = (
  db: Database,
  over: Partial<ConstructorParameters<typeof PortalMakerService>[0]> = {}
) =>
  new PortalMakerService({
    db,
    environment: 'test',
    orphanedFileService: new OrphanedFileService({ db, environment: 'test' }),
    feeFor: async () => FEE,
    plans: null,
    plansReady: over.plans != null,
    offers: undefined,
    ...over,
  });

export const docOf = (over: Partial<PortalDoc> = {}): PortalDoc => ({
  ...emptyDocument('Bone deep'),
  ...over,
});

export const stageOf = (
  id: string,
  pieces: readonly string[] = [],
  over: Partial<PortalDocStage> = {}
): PortalDocStage => ({
  id,
  name: 'First',
  gloss: '',
  about: '',
  picture: null,
  practices: pieces.map((content) => ({ content, tryIt: false })),
  ...over,
});

/** What place in the team whoever made a world's portals has from now on. */
export const makerIs = (
  db: Database | TestTx,
  world: PortalReadersWorld,
  place: {
    status: 'active' | 'inactive';
    role?: 'owner' | 'admin' | 'subscriber';
  }
) =>
  db
    .update(organizationMemberships)
    .set(place)
    .where(
      and(
        eq(organizationMemberships.organizationId, world.orgId),
        eq(organizationMemberships.userId, world.person('creator'))
      )
    );

/** Whoever makes the portals of a world can be paid, so they can be sold. */
export const canBePaid = async (
  db: Database,
  userId: string,
  orgId: string
) => {
  await db.insert(stripeConnectAccounts).values({
    userId,
    organizationId: orgId,
    stripeAccountId: `acct_${userId}`,
    status: 'active',
    chargesEnabled: true,
    payoutsEnabled: true,
  });
};

type Work = (tx: unknown) => Promise<unknown>;
/** The database, with transactions of another kind. */
export const dbWith = (
  db: Database,
  transaction: (work: Work) => Promise<unknown>
) =>
  new Proxy(db, {
    get(target, name) {
      if (name === 'transaction') return transaction;
      const has = Reflect.get(target, name);
      return typeof has === 'function' ? has.bind(target) : has;
    },
  });

/** The database, whose nth write in a transaction never comes back. */
export const stopsAt = (db: Database, n: number, count: { writes: number }) =>
  dbWith(db, (work) =>
    db.transaction((tx) =>
      work(
        new Proxy(tx, {
          get(target, name) {
            if (name === 'update' || name === 'insert' || name === 'delete') {
              count.writes += 1;
              if (count.writes === n) throw new Error(`stopped at ${n}`);
            }
            const has = Reflect.get(target, name);
            return typeof has === 'function' ? has.bind(target) : has;
          },
        })
      )
    )
  );

export { meanwhile, type TestTx } from '@codex/test-utils';
