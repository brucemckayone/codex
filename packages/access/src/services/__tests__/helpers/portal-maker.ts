/** The portal maker's service, and a document to give it. */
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

export type TestTx = Parameters<Parameters<Database['transaction']>[0]>[0];
/**
 * What `then` comes to, or what it is refused with, when it begins while what
 * `first` wrote is not there for anybody to see yet. `last` is what the first
 * does before it ends, with the other under way.
 */
export async function meanwhile(
  db: Database,
  first: (tx: TestTx) => Promise<unknown>,
  then: () => Promise<unknown>,
  last?: (tx: TestTx) => Promise<unknown>
): Promise<unknown> {
  let other: Promise<unknown> = Promise.resolve();
  await db.transaction(async (tx) => {
    await first(tx);
    other = then().catch((error) => error);
    await new Promise((resolve) => setTimeout(resolve, 500));
    await last?.(tx);
  });
  return other;
}
