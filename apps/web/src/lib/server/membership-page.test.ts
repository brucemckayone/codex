/**
 * Your membership page's plan (Codex-4mxee review S3): a failed read of the
 * org's plans fails the plan, so the page shows its failed box with Try
 * again, never "no membership on offer" for an org that sells one.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const { loadMembershipPage } = await import('./membership-page');

function api(tiers: () => Promise<unknown>) {
  return {
    subscription: { getCurrent: async () => null },
    tiers: { list: tiers },
    access: { listPublishedJourneys: async () => [] },
  } as never;
}

describe('loadMembershipPage: the plan', () => {
  it('is read with the org’s plans', async () => {
    const page = await loadMembershipPage(
      api(async () => [{ id: 'tier-1' }]),
      'org-1'
    );
    expect(page.plan).toEqual({
      ok: true,
      value: { current: null, tiers: [{ id: 'tier-1' }] },
    });
  });

  it('fails when the plans could not be read', async () => {
    const page = await loadMembershipPage(
      api(async () => {
        throw new Error('down');
      }),
      'org-1'
    );
    expect(page.plan).toEqual({ ok: false });
  });
});
