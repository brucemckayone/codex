/**
 * Profile Page Server Load Tests
 *
 * Tests for account profile page load function.
 * Note: Profile data is fetched client-side via async Remote Functions,
 * not in the server load. The load function only handles auth gating.
 */

import { redirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Mock SvelteKit modules before importing
vi.mock('@sveltejs/kit', () => ({
  redirect: vi.fn(),
}));

vi.mock('$lib/server/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('$lib/server/api')>();
  return { ...actual, createServerApi: vi.fn(actual.createServerApi) };
});

describe('Account Profile Page Load', () => {
  let mockLocals: { user: { id: string; email: string } | null };
  let mockPlatform: App.Platform;
  let mockCookies: Parameters<
    typeof import('../+page.server').load
  >[0]['cookies'];

  beforeEach(() => {
    vi.clearAllMocks();

    mockLocals = {
      user: { id: 'user-123', email: 'test@example.com' },
    };
    mockPlatform = { env: {} } as App.Platform;
    mockCookies = {
      get: vi.fn(() => 'session-cookie'),
      set: vi.fn(),
      delete: vi.fn(),
      serialize: vi.fn(),
      getAll: vi.fn(),
    } as unknown as Parameters<
      typeof import('../+page.server').load
    >[0]['cookies'];
  });

  it('redirects to login when locals.user is null', async () => {
    mockLocals.user = null;

    const { load } = await import('../+page.server');

    await load({
      locals: mockLocals,
      platform: mockPlatform,
      cookies: mockCookies,
    } as unknown as Parameters<typeof import('../+page.server').load>[0]);

    expect(redirect).toHaveBeenCalledWith(303, '/login?redirect=/account');
  });

  it('returns neither profile nor plans when authenticated and API unreachable', async () => {
    const { load } = await import('../+page.server');

    const result = await load({
      locals: mockLocals,
      platform: mockPlatform,
      cookies: mockCookies,
    } as unknown as Parameters<typeof import('../+page.server').load>[0]);

    expect(result).toEqual({ profile: null, plans: null });
  });

  // Each is its own: the plans not read keep nobody from their profile.
  it('hands on the plans they hold, and one read failing leaves the other', async () => {
    const plans = [{ id: 'plan-1', state: 'renews' }];
    const account = {
      getProfile: vi.fn(async () => ({ id: 'user-123' })),
      getPlans: vi.fn(async () => ({ plans })),
    };
    const { createServerApi } = await import('$lib/server/api');
    vi.mocked(createServerApi).mockReturnValue({ account } as never);
    const { load } = await import('../+page.server');
    const read = () =>
      load({
        locals: mockLocals,
        platform: mockPlatform,
        cookies: mockCookies,
      } as unknown as Parameters<typeof load>[0]);

    expect(await read()).toEqual({ profile: { id: 'user-123' }, plans });

    account.getPlans.mockRejectedValueOnce(new Error('down'));
    expect(await read()).toEqual({
      profile: { id: 'user-123' },
      plans: null,
    });
    account.getProfile.mockRejectedValueOnce(new Error('down'));
    expect(await read()).toEqual({ profile: null, plans });
  });
});
