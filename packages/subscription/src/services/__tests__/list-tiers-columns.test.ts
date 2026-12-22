/**
 * The public tier list names its columns (Codex-2emws).
 *
 * `listTiers` is unauthenticated and the org layout streams its result to the
 * browser, so it must select the seven columns the pages use and never the
 * Stripe product and price ids. DB-free: a recording stand-in for the query
 * builder captures the select shape; the real rows are covered by the
 * DB-backed case in tier-service.test.ts.
 */

import { describe, expect, it } from 'vitest';
import { TierService } from '../tier-service';

type Fields = Record<string, unknown>;

function recordingDb(): { db: unknown; selected: Fields[] } {
  const selected: Fields[] = [];
  const chain = {
    from: () => chain,
    where: () => chain,
    orderBy: () => Promise.resolve([]),
  };
  const db = {
    select: (fields?: Fields) => {
      selected.push(fields ?? {});
      return chain;
    },
  };
  return { db, selected };
}

describe('TierService.listTiers: selected columns', () => {
  it('selects only the seven page columns, no Stripe ids', async () => {
    const { db, selected } = recordingDb();
    const service = new TierService(
      // biome-ignore lint/suspicious/noExplicitAny: a recording stand-in for the query builder
      { db: db as any, dbWs: db as any, environment: 'test' },
      {} as never
    );

    await service.listTiers('00000000-0000-4000-8000-000000000001');

    expect(selected).toHaveLength(1);
    expect(Object.keys(selected[0] as Fields).sort()).toEqual(
      [
        'description',
        'id',
        'isRecommended',
        'name',
        'priceAnnual',
        'priceMonthly',
        'sortOrder',
      ].sort()
    );
    expect(Object.keys(selected[0] as Fields).join()).not.toMatch(/stripe/i);
  });
});
