/**
 * Route-layer tests for Your membership's reads (Codex-4mxee.10.7):
 *
 *   - GET /subscriptions/payment-method?organizationId=
 *   - GET /subscriptions/invoices?organizationId=&limit=&cursor=
 *   - GET /subscriptions/courses/mine?organizationId=
 *   - GET /purchases?organizationId=
 *   - GET /purchases/:id/receipt?organizationId=
 *
 * They pin the HTTP contract: the policy each route declares (auth and an
 * explicit, bound rate-limit preset), its input validation, the caller's id
 * and the org reaching the service, the envelope, and the 404 that never
 * confirms someone else's row exists. The Stripe reads themselves are
 * plan-billing.test.ts in @codex/subscription. Services are mocks: no
 * database, no Stripe.
 *
 * Harness: the `procedure` stand-in of subscriptions-account-routes.test.ts.
 */

import { mapErrorToResponse } from '@codex/service-errors';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@codex/subscription', async () => ({
  invalidateForUser: vi.fn(),
  SubscriptionService: vi.fn(),
}));

vi.mock('@codex/access', () => ({
  AccessRevocation: vi.fn().mockImplementation(() => ({
    clear: vi.fn().mockResolvedValue(undefined),
  })),
}));

interface ProcedureConfig {
  policy?: { auth?: string; rateLimit?: string };
  input?: {
    body?: { safeParse: (v: unknown) => unknown };
    query?: { safeParse: (v: unknown) => unknown };
    params?: { safeParse: (v: unknown) => unknown };
  };
  handler: (ctx: unknown) => Promise<unknown>;
  successStatus?: number;
}

/** The policy of the route that served the last request. */
const served: { policy?: ProcedureConfig['policy'] } = {};

vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  type Parsed = {
    success: boolean;
    data?: unknown;
    error?: { issues: unknown };
  };
  const invalid = (
    c: { json: (body: unknown, status?: number) => unknown },
    parsed: Parsed
  ) =>
    c.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: parsed.error?.issues,
        },
      },
      400
    );
  return {
    ...actual,
    procedure: (config: ProcedureConfig) => {
      return async (c: {
        req: {
          json: () => Promise<unknown>;
          query: () => Record<string, string>;
          param: () => Record<string, string>;
        };
        get: (key: string) => unknown;
        json: (body: unknown, status?: number) => unknown;
      }) => {
        served.policy = config.policy;
        const testUser = c.get('__testUser') as { id: string } | null;
        if (config.policy?.auth === 'required' && !testUser) {
          return c.json(
            {
              error: {
                code: 'UNAUTHORIZED',
                message: 'Authentication required',
              },
            },
            401
          );
        }
        const parse = (schema: unknown, raw: unknown) =>
          (schema as { safeParse: (v: unknown) => Parsed }).safeParse(raw);

        let body: unknown = {};
        if (config.input?.body) {
          const parsed = parse(
            config.input.body,
            await c.req.json().catch(() => ({}))
          );
          if (!parsed.success) return invalid(c, parsed);
          body = parsed.data;
        }
        let query: unknown = {};
        if (config.input?.query) {
          const parsed = parse(config.input.query, c.req.query());
          if (!parsed.success) return invalid(c, parsed);
          query = parsed.data;
        }
        let params: unknown = {};
        if (config.input?.params) {
          const parsed = parse(config.input.params, c.req.param());
          if (!parsed.success) return invalid(c, parsed);
          params = parsed.data;
        }

        try {
          const result = await config.handler({
            user: testUser,
            input: { body, query, params },
            services: c.get('__testServices'),
          });
          if (result instanceof actual.PaginatedResult) {
            return c.json(
              { items: result.items, pagination: result.pagination },
              200
            );
          }
          return c.json({ data: result }, 200);
        } catch (error) {
          const { statusCode, response } = mapErrorToResponse(error, {
            logError: false,
          });
          return c.json(
            response,
            statusCode as 400 | 401 | 402 | 404 | 409 | 500
          );
        }
      };
    },
  };
});

import {
  ConflictError,
  NotFoundError,
  ServiceError,
} from '@codex/service-errors';
import { Hono } from 'hono';
import purchases from '../purchases';
import subscriptions from '../subscriptions';

const USER_ID = 'memberusid9999999999999999999';
const ORG_ID = '323e4567-e89b-12d3-a456-426614174002';
const PURCHASE_ID = '22222222-2222-4222-9222-222222222222';

const CARD = {
  kind: 'course',
  id: '11111111-1111-4111-9111-111111111111',
  planName: 'Breathwork',
  status: 'past_due',
  card: { brand: 'visa', last4: '4242', expMonth: 4, expYear: 2029 },
  cardSource: 'plan',
  nextAttempt: '2026-12-20T09:00:00.000Z',
  waitingBilling: null,
};
const PAGE = {
  items: [
    {
      id: 'in_1',
      kind: 'membership',
      planId: '33333333-3333-4333-9333-333333333333',
      planName: 'Circle',
      status: 'paid',
      amountCents: 1000,
      currency: 'gbp',
      createdAt: '2026-12-01T00:00:00.000Z',
      paidAt: '2026-12-01T00:01:00.000Z',
      receiptUrl: 'https://invoice.stripe.com/i/1',
    },
  ],
  nextCursor: '1764547200_in_1',
};

const PREVIEW = {
  amountDueCents: 7467,
  prorationLineItems: [{ description: 'Unused time', amountCents: -533 }],
  newRecurringAmountCents: 8000,
  newRecurringInterval: 'year',
  prorationDate: 1_765_000_000,
  takesEffect: 'now',
  nextBillAt: '2027-12-16T00:00:00.000Z',
  quote: 'due:7467|lines:-533,8000|next:2027-12-16',
};
const COURSE_CARD = {
  id: '11111111-1111-4111-9111-111111111111',
  billingInterval: 'year',
};

function services() {
  return {
    membershipBilling: {
      getPlanPaymentMethods: vi.fn().mockResolvedValue([CARD]),
      listPlanInvoices: vi.fn().mockResolvedValue(PAGE),
      getPurchaseReceipt: vi
        .fn()
        .mockResolvedValue({ receiptUrl: 'https://pay.stripe.com/receipts/x' }),
    },
    coursePlanBilling: {
      previewBillingChange: vi.fn().mockResolvedValue(PREVIEW),
      changeBilling: vi.fn().mockResolvedValue(COURSE_CARD),
      keepCurrentBilling: vi.fn().mockResolvedValue(COURSE_CARD),
    },
    courseSubscription: {
      listForUser: vi.fn().mockResolvedValue({
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      }),
    },
    purchase: {
      getPurchaseHistory: vi.fn().mockResolvedValue({
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      }),
      formatPurchasesForClient: vi.fn((raw: unknown) => raw),
    },
  };
}

function buildApp(user: { id: string } | null = { id: USER_ID }) {
  const mocks = services();
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    c.set('__testUser', user);
    c.set('__testServices', mocks);
    await next();
  });
  const mount = app as unknown as { route: (p: string, r: unknown) => void };
  mount.route('/subscriptions', subscriptions);
  mount.route('/purchases', purchases);
  return { app, mocks };
}

const get = (path: string) => new Request(`http://localhost${path}`);
const post = (path: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeEach(() => {
  served.policy = undefined;
});

// ─── GET /subscriptions/payment-method ────────────────────────────────────────

describe('GET /subscriptions/payment-method', () => {
  const path = `/subscriptions/payment-method?organizationId=${ORG_ID}`;

  it("answers with each of the caller's plans' cards at that org", async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(get(path));

    expect(res.status).toBe(200);
    expect(mocks.membershipBilling.getPlanPaymentMethods).toHaveBeenCalledWith(
      USER_ID,
      ORG_ID
    );
    expect(await res.json()).toEqual({ data: [CARD] });
    // A Stripe read: an explicit preset this worker binds (rate-limits.test.ts).
    expect(served.policy).toEqual({ auth: 'required', rateLimit: 'api' });
  });

  it('signed out: 401, Stripe never asked', async () => {
    const { app, mocks } = buildApp(null);

    const res = await app.request(get(path));

    expect(res.status).toBe(401);
    expect(
      mocks.membershipBilling.getPlanPaymentMethods
    ).not.toHaveBeenCalled();
  });

  it.each([
    ['no org', '/subscriptions/payment-method'],
    [
      'an org that is not a uuid',
      '/subscriptions/payment-method?organizationId=hollow-oak',
    ],
  ])('%s: 400', async (_, url) => {
    const { app, mocks } = buildApp();

    const res = await app.request(get(url));

    expect(res.status).toBe(400);
    expect(
      mocks.membershipBilling.getPlanPaymentMethods
    ).not.toHaveBeenCalled();
  });

  it('the wrong method: no route answers', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(post(path));

    expect(res.status).toBe(404);
    expect(
      mocks.membershipBilling.getPlanPaymentMethods
    ).not.toHaveBeenCalled();
  });
});

// ─── GET /subscriptions/invoices ──────────────────────────────────────────────

describe('GET /subscriptions/invoices', () => {
  it('six by default, for the caller at that org, in its own envelope', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(
      get(`/subscriptions/invoices?organizationId=${ORG_ID}`)
    );

    expect(res.status).toBe(200);
    expect(mocks.membershipBilling.listPlanInvoices).toHaveBeenCalledWith(
      USER_ID,
      ORG_ID,
      { limit: 6, cursor: undefined }
    );
    expect(await res.json()).toEqual({ data: PAGE });
    expect(served.policy).toEqual({ auth: 'required', rateLimit: 'api' });
  });

  it('Show all: the limit and the cursor are passed on', async () => {
    const { app, mocks } = buildApp();

    await app.request(
      get(
        `/subscriptions/invoices?organizationId=${ORG_ID}&limit=50&cursor=1764547200_in_1`
      )
    );

    expect(mocks.membershipBilling.listPlanInvoices).toHaveBeenCalledWith(
      USER_ID,
      ORG_ID,
      { limit: 50, cursor: '1764547200_in_1' }
    );
  });

  it.each([
    ['no org', ''],
    ['a cursor that is not one', `organizationId=${ORG_ID}&cursor=in_1`],
    ['more than fifty', `organizationId=${ORG_ID}&limit=51`],
    ['a limit of nought', `organizationId=${ORG_ID}&limit=0`],
  ])('%s: 400', async (_, qs) => {
    const { app, mocks } = buildApp();

    const res = await app.request(get(`/subscriptions/invoices?${qs}`));

    expect(res.status).toBe(400);
    expect(mocks.membershipBilling.listPlanInvoices).not.toHaveBeenCalled();
  });

  it('signed out: 401', async () => {
    const { app, mocks } = buildApp(null);

    const res = await app.request(
      get(`/subscriptions/invoices?organizationId=${ORG_ID}`)
    );

    expect(res.status).toBe(401);
    expect(mocks.membershipBilling.listPlanInvoices).not.toHaveBeenCalled();
  });

  it('the wrong method: no route answers', async () => {
    const { app } = buildApp();

    const res = await app.request(
      post(`/subscriptions/invoices?organizationId=${ORG_ID}`)
    );

    expect(res.status).toBe(404);
  });
});

// ─── The organisation filters on the existing lists ───────────────────────────

describe('GET /subscriptions/courses/mine?organizationId=', () => {
  it("passes the org on, so only that org's course plans come back", async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(
      get(`/subscriptions/courses/mine?organizationId=${ORG_ID}&limit=50`)
    );

    expect(res.status).toBe(200);
    expect(mocks.courseSubscription.listForUser).toHaveBeenCalledWith(USER_ID, {
      page: 1,
      limit: 50,
      organizationId: ORG_ID,
    });
  });

  it('an org that is not a uuid: 400', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(
      get('/subscriptions/courses/mine?organizationId=hollow-oak')
    );

    expect(res.status).toBe(400);
    expect(mocks.courseSubscription.listForUser).not.toHaveBeenCalled();
  });
});

describe('GET /purchases?organizationId=', () => {
  it("passes the org on, so only that org's purchases come back", async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(get(`/purchases?organizationId=${ORG_ID}`));

    expect(res.status).toBe(200);
    expect(mocks.purchase.getPurchaseHistory).toHaveBeenCalledWith(USER_ID, {
      page: 1,
      limit: 20,
      organizationId: ORG_ID,
    });
  });

  it('an org that is not a uuid: 400', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(get('/purchases?organizationId=hollow-oak'));

    expect(res.status).toBe(400);
    expect(mocks.purchase.getPurchaseHistory).not.toHaveBeenCalled();
  });
});

// ─── GET /purchases/:id/receipt ───────────────────────────────────────────────

describe('GET /purchases/:id/receipt', () => {
  const path = `/purchases/${PURCHASE_ID}/receipt?organizationId=${ORG_ID}`;

  it("answers with the caller's receipt, scoped to them and the org", async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(get(path));

    expect(res.status).toBe(200);
    expect(mocks.membershipBilling.getPurchaseReceipt).toHaveBeenCalledWith(
      PURCHASE_ID,
      USER_ID,
      ORG_ID
    );
    expect(await res.json()).toEqual({
      data: { receiptUrl: 'https://pay.stripe.com/receipts/x' },
    });
    expect(served.policy).toEqual({ auth: 'required', rateLimit: 'api' });
  });

  it("another person's, or another org's: 404, and the body names nothing of it", async () => {
    const { app, mocks } = buildApp();
    mocks.membershipBilling.getPurchaseReceipt.mockRejectedValueOnce(
      new NotFoundError('Purchase not found', { purchaseId: PURCHASE_ID })
    );

    const res = await app.request(get(path));

    expect(res.status).toBe(404);
    const body = JSON.stringify(await res.json());
    expect(body).not.toContain('receiptUrl');
    expect(body).not.toContain('stripe.com');
  });

  it('nothing was charged: 404 RECEIPT_NOT_FOUND', async () => {
    const { app, mocks } = buildApp();
    mocks.membershipBilling.getPurchaseReceipt.mockRejectedValueOnce(
      new NotFoundError('This purchase has no receipt', {
        code: 'RECEIPT_NOT_FOUND',
        purchaseId: PURCHASE_ID,
      })
    );

    const res = await app.request(get(path));

    expect(res.status).toBe(404);
    const body = (await res.json()) as {
      error: { details?: { code?: string } };
    };
    expect(body.error.details?.code).toBe('RECEIPT_NOT_FOUND');
  });

  it('signed out: 401, Stripe never asked', async () => {
    const { app, mocks } = buildApp(null);

    const res = await app.request(get(path));

    expect(res.status).toBe(401);
    expect(mocks.membershipBilling.getPurchaseReceipt).not.toHaveBeenCalled();
  });

  it.each([
    ['no org', `/purchases/${PURCHASE_ID}/receipt`],
    [
      'an id that is not a uuid',
      `/purchases/pi_123/receipt?organizationId=${ORG_ID}`,
    ],
  ])('%s: 400', async (_, url) => {
    const { app, mocks } = buildApp();

    const res = await app.request(get(url));

    expect(res.status).toBe(400);
    expect(mocks.membershipBilling.getPurchaseReceipt).not.toHaveBeenCalled();
  });

  it('the wrong method: no route answers', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(post(path));

    expect(res.status).toBe(404);
    expect(mocks.membershipBilling.getPurchaseReceipt).not.toHaveBeenCalled();
  });
});

// ─── A course plan's change of billing ────────────────────────────────────────

describe.each([
  ['preview-billing-change', 'previewBillingChange'],
  ['change-billing', 'changeBilling'],
] as const)('POST /subscriptions/courses/:id/%s', (action, method) => {
  const COURSE_SUB_ID = '11111111-1111-4111-9111-111111111111';
  const path = `/subscriptions/courses/${COURSE_SUB_ID}/${action}`;
  const body =
    action === 'change-billing'
      ? {
          organizationId: ORG_ID,
          billingInterval: 'year',
          prorationDate: PREVIEW.prorationDate,
          quote: PREVIEW.quote,
          newRecurringAmountCents: 8000,
        }
      : { organizationId: ORG_ID, billingInterval: 'year' };

  it('acts for the caller at that org on that plan, with the strict preset', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(post(path, body));

    expect(res.status).toBe(200);
    const { organizationId: _, ...rest } = body;
    expect(mocks.coursePlanBilling[method]).toHaveBeenCalledWith(
      USER_ID,
      ORG_ID,
      COURSE_SUB_ID,
      ...(action === 'change-billing' ? [rest] : ['year'])
    );
    expect(await res.json()).toEqual({
      data: action === 'change-billing' ? COURSE_CARD : PREVIEW,
    });
    // A Stripe preview or write: strict, as the membership's pair.
    expect(served.policy).toEqual({ auth: 'required', rateLimit: 'strict' });
  });

  it('signed out: 401, nothing asked', async () => {
    const { app, mocks } = buildApp(null);

    const res = await app.request(post(path, body));

    expect(res.status).toBe(401);
    expect(mocks.coursePlanBilling[method]).not.toHaveBeenCalled();
  });

  it.each([
    ['no org', { ...body, organizationId: undefined }],
    ['a billing that is not one', { ...body, billingInterval: 'week' }],
  ])('%s: 400', async (_, bad) => {
    const { app, mocks } = buildApp();

    const res = await app.request(post(path, bad));

    expect(res.status).toBe(400);
    expect(mocks.coursePlanBilling[method]).not.toHaveBeenCalled();
  });

  it('an id that is not a uuid: 400', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(
      post(`/subscriptions/courses/sub_1/${action}`, body)
    );

    expect(res.status).toBe(400);
    expect(mocks.coursePlanBilling[method]).not.toHaveBeenCalled();
  });

  it('the wrong method: no route answers', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(get(path));

    expect(res.status).toBe(404);
    expect(mocks.coursePlanBilling[method]).not.toHaveBeenCalled();
  });

  it.each([
    [
      "not the caller's, or another org's",
      new NotFoundError('Course subscription not found', {
        code: 'COURSE_SUBSCRIPTION_NOT_FOUND',
      }),
      404,
      'COURSE_SUBSCRIPTION_NOT_FOUND',
    ],
    [
      'past due',
      new ConflictError('A payment is due.', {
        code: 'COURSE_PLAN_PAYMENT_DUE',
      }),
      409,
      'COURSE_PLAN_PAYMENT_DUE',
    ],
    [
      'cancelled',
      new ConflictError('Reactivate first.', {
        code: 'TIER_CHANGE_CANCELLING',
      }),
      409,
      'TIER_CHANGE_CANCELLING',
    ],
    [
      'not sold both ways',
      new ConflictError('Not offered.', {
        code: 'COURSE_PLAN_BILLING_NOT_SOLD',
      }),
      409,
      'COURSE_PLAN_BILLING_NOT_SOLD',
    ],
  ])('%s: %i with its code', async (_, error, status, code) => {
    const { app, mocks } = buildApp();
    mocks.coursePlanBilling[method].mockRejectedValueOnce(error);

    const res = await app.request(post(path, body));

    expect(res.status).toBe(status);
    const json = (await res.json()) as {
      error: { details?: { code?: string } };
    };
    expect(json.error.details?.code).toBe(code);
  });
});

describe('POST /subscriptions/courses/:id/keep-current-billing', () => {
  const COURSE_SUB_ID = '11111111-1111-4111-9111-111111111111';
  const path = `/subscriptions/courses/${COURSE_SUB_ID}/keep-current-billing`;
  const body = { organizationId: ORG_ID };

  it('calls off the move for the caller at that org on that plan, with the strict preset', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(post(path, body));

    expect(res.status).toBe(200);
    expect(mocks.coursePlanBilling.keepCurrentBilling).toHaveBeenCalledWith(
      USER_ID,
      ORG_ID,
      COURSE_SUB_ID
    );
    expect(await res.json()).toEqual({ data: COURSE_CARD });
    expect(served.policy).toEqual({ auth: 'required', rateLimit: 'strict' });
  });

  it('signed out: 401, nothing asked', async () => {
    const { app, mocks } = buildApp(null);

    const res = await app.request(post(path, body));

    expect(res.status).toBe(401);
    expect(mocks.coursePlanBilling.keepCurrentBilling).not.toHaveBeenCalled();
  });

  it.each([
    ['no org', {}],
    ['an org that is not a uuid', { organizationId: 'org_1' }],
  ])('%s: 400', async (_, bad) => {
    const { app, mocks } = buildApp();

    const res = await app.request(post(path, bad));

    expect(res.status).toBe(400);
    expect(mocks.coursePlanBilling.keepCurrentBilling).not.toHaveBeenCalled();
  });

  it('the wrong method: no route answers', async () => {
    const { app, mocks } = buildApp();

    const res = await app.request(get(path));

    expect(res.status).toBe(404);
    expect(mocks.coursePlanBilling.keepCurrentBilling).not.toHaveBeenCalled();
  });

  it("not the caller's, or another org's: 404 with the list's code", async () => {
    const { app, mocks } = buildApp();
    mocks.coursePlanBilling.keepCurrentBilling.mockRejectedValueOnce(
      new NotFoundError('Course subscription not found', {
        code: 'COURSE_SUBSCRIPTION_NOT_FOUND',
      })
    );

    const res = await app.request(post(path, body));

    expect(res.status).toBe(404);
    const json = (await res.json()) as {
      error: { details?: { code?: string } };
    };
    expect(json.error.details?.code).toBe('COURSE_SUBSCRIPTION_NOT_FOUND');
  });
});

/** A refusal with its own top-level code, as the service's are. */
class Refusal extends ServiceError {}

describe('POST /subscriptions/courses/:id/change-billing refusals of its own', () => {
  const path =
    '/subscriptions/courses/11111111-1111-4111-9111-111111111111/change-billing';
  const body = {
    organizationId: ORG_ID,
    billingInterval: 'year',
    prorationDate: PREVIEW.prorationDate,
    quote: PREVIEW.quote,
    newRecurringAmountCents: 8000,
  };

  it.each([
    ['no prorationDate', { ...body, prorationDate: undefined }],
    [
      'no newRecurringAmountCents',
      { ...body, newRecurringAmountCents: undefined },
    ],
    ['a quote that is not one', { ...body, quote: 'due:1' }],
  ])('%s: 400, so a stale price can never pass unchecked', async (_, bad) => {
    const { app, mocks } = buildApp();

    const res = await app.request(post(path, bad));

    expect(res.status).toBe(400);
    expect(mocks.coursePlanBilling.changeBilling).not.toHaveBeenCalled();
  });

  it('a stale price: 409 TIER_CHANGE_PREVIEW_EXPIRED', async () => {
    const { app, mocks } = buildApp();
    mocks.coursePlanBilling.changeBilling.mockRejectedValueOnce(
      new Refusal(
        'Prices changed. Review the change again.',
        'TIER_CHANGE_PREVIEW_EXPIRED',
        409
      )
    );

    const res = await app.request(post(path, body));

    expect(res.status).toBe(409);
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe('TIER_CHANGE_PREVIEW_EXPIRED');
  });

  it('a declined card: 402 PAYMENT_REQUIRED', async () => {
    const { app, mocks } = buildApp();
    mocks.coursePlanBilling.changeBilling.mockRejectedValueOnce(
      new Refusal('Your card was declined.', 'PAYMENT_REQUIRED', 402)
    );

    const res = await app.request(post(path, body));

    expect(res.status).toBe(402);
  });
});
