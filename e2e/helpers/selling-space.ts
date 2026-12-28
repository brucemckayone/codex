/**
 * A creator and their space, ready to sell, and what the paid journeys ask of
 * a buyer or a member: may they open this piece now?
 */

import { dbHttp, schema } from '@codex/database';
import {
  authFixture,
  expectSuccessResponse,
  httpClient,
  unwrapApiResponse,
} from '@codex/test-utils/e2e';
import { eq } from 'drizzle-orm';
import { markVideoReady } from './media';
import {
  type CleanUp,
  createUnverifiedConnectAccount,
  deleteConnectAccount,
  type StripeClient,
} from './stripe-test-mode';
import type { createScopedTestContext } from './test-isolation';
import { WORKER_URLS } from './worker-urls';

export const PASSWORD = 'SecurePassword123!';

type TestContext = ReturnType<typeof createScopedTestContext>;

type WebhookSecret =
  | 'STRIPE_WEBHOOK_SECRET_BOOKING'
  | 'STRIPE_WEBHOOK_SECRET_PAYMENT'
  | 'STRIPE_WEBHOOK_SECRET_SUBSCRIPTION'
  | 'STRIPE_WEBHOOK_SECRET_DISPUTE';

/**
 * A secret the deliveries are signed with. Missing, the file fails: a skip
 * is how the payout flows went unexercised in CI (Codex-chh3e).
 */
export function webhookSecret(name: WebhookSecret): string {
  const secret = process.env[name];
  if (!secret) {
    throw new Error(`${name} is not set: this file signs its webhooks with it`);
  }
  return secret;
}

export function jsonHeaders(cookie: string, origin: string) {
  return { Cookie: cookie, 'Content-Type': 'application/json', Origin: origin };
}

/** What somebody gets when they ask to stream the piece now. */
export async function streamStatus(
  cookie: string,
  contentId: string
): Promise<number> {
  const response = await httpClient.get(
    `${WORKER_URLS.content}/api/access/content/${contentId}/stream`,
    { headers: { Cookie: cookie, Origin: WORKER_URLS.content } }
  );
  return response.status;
}

/** What they get when their player saves how far they are. */
export async function saveStatus(
  cookie: string,
  contentId: string,
  positionSeconds: number
): Promise<number> {
  const response = await httpClient.post(
    `${WORKER_URLS.content}/api/access/content/${contentId}/progress`,
    {
      headers: jsonHeaders(cookie, WORKER_URLS.content),
      data: { positionSeconds, durationSeconds: VIDEO_SECONDS },
    }
  );
  return response.status;
}

const VIDEO_SECONDS = 300;

const connectState = (payable: boolean) => ({
  status: payable ? ('active' as const) : ('restricted' as const),
  chargesEnabled: payable,
  payoutsEnabled: payable,
});

export interface SellingSpace {
  creatorId: string;
  creatorCookie: string;
  organizationId: string;
  /** Publish a video in it; `access` is who may open it, as the studio sends it. */
  publishVideo(label: string, access: object): Promise<string>;
  /**
   * Whether the creator can be paid, by the row `account.updated` leaves. It
   * begins so: a priced or plan-only piece is published then, and a plan's
   * checkout opens. Before anything is paid it is taken back, for Stripe has
   * not really enabled charges on the account: what they earn waits, and no
   * money is sent to it.
   */
  setPayable(payable: boolean): Promise<void>;
}

/**
 * The account at Stripe is real, so a refund's late-transfer lookup gets
 * production's answer rather than an error alert
 * (`createUnverifiedConnectAccount`); it goes in `cleanUp`.
 */
export async function createSellingSpace(
  ctx: TestContext,
  stripe: StripeClient,
  cleanUp: CleanUp,
  label: string
): Promise<SellingSpace> {
  const creator = await authFixture.registerUser({
    email: ctx.email('creator'),
    password: PASSWORD,
    name: ctx.name('Creator'),
    role: 'creator',
  });
  const { cookie } = creator;
  const creatorId = creator.user.id;

  const orgResponse = await httpClient.post(
    `${WORKER_URLS.organization}/api/organizations`,
    {
      headers: jsonHeaders(cookie, WORKER_URLS.organization),
      data: { name: ctx.name(`${label} Org`), slug: ctx.slug(`${label}-org`) },
    }
  );
  await expectSuccessResponse(orgResponse, 201);
  const organizationId = unwrapApiResponse(await orgResponse.json()).id;

  const stripeAccountId = await createUnverifiedConnectAccount(
    stripe,
    creatorId
  );
  cleanUp.later(() => deleteConnectAccount(stripe, stripeAccountId));
  await dbHttp.insert(schema.stripeConnectAccounts).values({
    userId: creatorId,
    stripeAccountId,
    ...connectState(true),
    onboardingCompletedAt: new Date(),
  });

  const contentApi = async (path: string, data?: object) => {
    const response = await httpClient.post(`${WORKER_URLS.content}${path}`, {
      headers: jsonHeaders(cookie, WORKER_URLS.content),
      ...(data && { data }),
    });
    await expectSuccessResponse(response, data ? 201 : 200);
    return unwrapApiResponse(await response.json());
  };

  return {
    creatorId,
    creatorCookie: cookie,
    organizationId,
    publishVideo: async (piece, access) => {
      const media = await contentApi('/api/media', {
        title: ctx.name(`${piece} Media`),
        mediaType: 'video',
        fileSizeBytes: 1048576,
        mimeType: 'video/mp4',
      });
      await markVideoReady(media.id, {
        hlsMasterPlaylistKey: `e2e/hls/${ctx.id(piece)}/master.m3u8`,
        thumbnailKey: `e2e/thumbnails/${ctx.id(piece)}/thumb.jpg`,
        durationSeconds: VIDEO_SECONDS,
      });
      const { id } = await contentApi('/api/content', {
        title: ctx.name(`${piece} Video`),
        slug: ctx.slug(`${piece}-video`),
        contentType: 'video',
        mediaItemId: media.id,
        organizationId,
        ...access,
      });
      await contentApi(`/api/content/${id}/publish`);
      return id;
    },
    setPayable: async (payable) => {
      await dbHttp
        .update(schema.stripeConnectAccounts)
        .set({ ...connectState(payable), updatedAt: new Date() })
        .where(eq(schema.stripeConnectAccounts.userId, creatorId));
    },
  };
}
