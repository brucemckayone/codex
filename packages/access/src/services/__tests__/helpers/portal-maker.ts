/** The portal maker's service, and a document to give it. */
import { stripeConnectAccounts } from '@codex/database/schema';
import { OrphanedFileService } from '@codex/image-processing';
import type { PortalDoc, PortalDocStage } from '@codex/shared-types';
import type { Database } from '@codex/test-utils';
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

export { meanwhile, type TestTx } from '@codex/test-utils';
