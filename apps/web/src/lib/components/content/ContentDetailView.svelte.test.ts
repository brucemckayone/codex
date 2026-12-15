/**
 * ContentDetailView — the media slot never claims a paywall it has no verdict
 * for (Codex-h3ipg).
 *
 * The view used to render the player only for `hasAccess && streamingUrl`, and
 * every other state fell to the lock, whose copy read "Purchase to watch" for
 * any signed-in viewer. So an owner, a buyer or a subscriber whose media was
 * still processing, or a free item with no media, saw a paywall. These tests
 * pin the three states apart:
 *   - access with nothing to play → a plain note, no lock, no purchase copy;
 *   - a FAILED check → "couldn't check your access", and no purchase gate;
 *   - a real lock → copy that names the real reason, purchase only when paid.
 *
 * And Buy is offered only when a purchase would open the item (Codex-2hxff.14):
 * `canBeSold`, not a price alone, decides it, on the page and in the preview.
 */

import { PRICE_LIMITS } from '@codex/constants';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { formatSentenceDate } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import {
  createRawSnippet,
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/state', () => ({
  page: { url: new URL('http://localhost/content/morning-somatic-flow') },
}));
vi.mock('$app/navigation', () => ({ invalidate: vi.fn() }));
vi.mock('$lib/remote/org.remote', () => ({ followOrganization: vi.fn() }));
vi.mock('$lib/remote/checkout.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return { createCheckout: createFakeRemoteForm() };
});
vi.mock('$lib/components/VideoPlayer/hls', () => ({
  createHlsPlayer: vi.fn(async () => ({ hls: null, cleanup: () => {} })),
}));
vi.mock('$lib/remote/subscription.remote', () => ({
  reactivateSubscription: vi.fn(),
}));
// The paywall's SubscribeButton reads the member's row from here: empty
// unless a test seeds one.
const { subscriptionRows } = vi.hoisted(() => ({
  subscriptionRows: new Map<string, unknown>(),
}));
vi.mock('$lib/collections', async (importOriginal) => ({
  ...(await importOriginal<typeof import('$lib/collections')>()),
  subscriptionCollection: { state: subscriptionRows, update: vi.fn() },
}));
vi.mock('$lib/remote/account.remote', () => ({ openBillingPortal: vi.fn() }));
vi.mock('$lib/collections/progress', () => ({ updateLocalProgress: vi.fn() }));
vi.mock('$lib/components/ui/Toast', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));
// The view lazy-loads its player in an effect as soon as the content is video
// or audio. No test here plays anything, and the real modules pull in
// media-chrome and hls, a load slow enough on CI that the file ended with it
// still in flight and vitest failed the run on "Closing rpc while 'fetch' was
// pending". Stub them, and settle every dynamic import before teardown.
const mockVideoPlayer = vi.hoisted(() => vi.fn());
vi.mock('$lib/components/VideoPlayer/VideoPlayer.svelte', () => ({
  default: mockVideoPlayer,
}));
vi.mock('$lib/components/AudioPlayer', () => ({ AudioPlayer: () => {} }));

import ContentDetailView from './ContentDetailView.svelte';

type Props = Parameters<typeof ContentDetailView>[1];
type Content = Props['content'];

const PURCHASE_FORM = 'test-purchase-form';

function makeContent(overrides: Record<string, unknown> = {}): Content {
  return {
    id: 'c1',
    title: 'Morning Somatic Flow',
    slug: 'morning-somatic-flow',
    contentType: 'video',
    description: 'A gentle start.',
    organizationId: 'org-1',
    priceCents: 0,
    isPurchasable: false,
    courseOnly: false,
    isTierGated: false,
    includedInTierIds: [],
    isFollowerGated: false,
    isTeamOnly: false,
    mediaItem: { id: 'm1', durationSeconds: 754, thumbnailUrl: null },
    ...overrides,
  } as unknown as Content;
}

/** Marked for sale at a price checkout accepts. */
const SELLABLE = { isPurchasable: true, priceCents: 900 };

let component: ReturnType<typeof mount> | null = null;

const defaultProps = () => ({
  contentBodyHtml: null,
  hasAccess: false,
  streamingUrl: null,
  waveformUrl: null,
  progress: null,
  isAuthenticated: true,
  formResult: null,
  creatorName: 'Luzura',
  titleSuffix: 'Of Blood and Bones',
  purchaseForm: createRawSnippet(() => ({
    render: () => `<form class="${PURCHASE_FORM}"></form>`,
  })),
});

function render(props: Partial<Props> & { content: Content }) {
  component = mount(ContentDetailView, {
    target: document.body,
    props: { ...defaultProps(), ...props } as Props,
  });
  flushSync();
}

function player(): HTMLElement {
  const el = document.querySelector<HTMLElement>('.content-detail__player');
  if (!el) throw new Error('no player slot rendered');
  return el;
}

const bodyText = () => document.body.textContent ?? '';

afterEach(async () => {
  await vi.dynamicImportSettled();
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  subscriptionRows.clear();
});

describe('access with nothing to play', () => {
  test('a granted video with no stream says it is not ready, never a paywall', () => {
    render({ content: makeContent(), hasAccess: true });
    expect(player().textContent).toContain(
      "This video isn't ready to play yet"
    );
    expect(
      player().querySelector('.content-detail__preview--unplayable')
    ).not.toBeNull();
    expect(player().querySelector('.content-detail__lock-icon')).toBeNull();
    expect(bodyText()).not.toContain('Purchase to watch');
  });

  test('a granted audio item gets the same note in its own card', () => {
    render({ content: makeContent({ contentType: 'audio' }), hasAccess: true });
    expect(player().textContent).toContain(
      "This audio isn't ready to play yet"
    );
    expect(
      player().querySelector('.content-detail__audio-locked--unplayable')
    ).not.toBeNull();
    expect(player().querySelector('.content-detail__lock-icon')).toBeNull();
    expect(bodyText()).not.toContain('Purchase to watch');
  });

  test('a paid item the viewer owns is not offered for sale again', () => {
    render({ content: makeContent({ priceCents: 900 }), hasAccess: true });
    expect(player().textContent).toContain(
      "This video isn't ready to play yet"
    );
    expect(document.querySelector(`.${PURCHASE_FORM}`)).toBeNull();
    expect(bodyText()).not.toContain('Purchase to watch');
  });

  test('public content whose check failed says it could not load', () => {
    render({
      content: makeContent(),
      hasAccess: true,
      accessCheckFailed: true,
    });
    expect(player().textContent).toContain("We couldn't load this video");
    expect(player().textContent).toContain('Refresh the page to try again.');
  });

  test('an anonymous visitor with media still gets the sign-in lock', () => {
    // A stream needs a session, so "not ready" would be wrong here.
    render({ content: makeContent(), hasAccess: true, isAuthenticated: false });
    expect(player().textContent).toContain('Sign in to watch');
    expect(
      player().querySelector('.content-detail__preview--unplayable')
    ).toBeNull();
  });

  test('an anonymous visitor on a free item with NO media is not asked to sign in', () => {
    render({
      content: makeContent({ mediaItem: null }),
      hasAccess: true,
      isAuthenticated: false,
    });
    expect(player().textContent).toContain(
      "This video isn't ready to play yet"
    );
    expect(player().textContent).not.toContain('Sign in to watch');
  });
});

// A signed-in reader of a free video: access is known, the stream URL is still
// on its way. The slot waits on a skeleton, then plays the film, and never
// mounts the locked preview in between (Codex-i8x6z).
describe('a free video while its stream URL loads (Codex-i8x6z)', () => {
  test('shows the skeleton, never the preview, then the player', async () => {
    const STREAM = 'https://content-api.test/hls/master.m3u8?token=t';
    mockVideoPlayer.mockClear();
    const props = $state({
      ...defaultProps(),
      content: makeContent({
        mediaItem: {
          id: 'm1',
          durationSeconds: 754,
          thumbnailUrl: null,
          hlsPreviewUrl: 'https://cdn.example.test/c1/preview/preview.m3u8',
        },
      }),
      hasAccess: true,
      accessLoading: true,
      streamingUrl: null as string | null,
    });
    component = mount(ContentDetailView, {
      target: document.body,
      props: props as Props,
    });
    flushSync();

    expect(document.querySelector('.preview-player')).toBeNull();
    expect(
      player().querySelector('.content-detail__player-skeleton')
    ).not.toBeNull();

    props.accessLoading = false;
    props.streamingUrl = STREAM;
    flushSync();
    await vi.dynamicImportSettled();
    flushSync();

    expect(document.querySelector('.preview-player')).toBeNull();
    expect(mockVideoPlayer.mock.lastCall?.[1].src).toBe(STREAM);
  });
});

describe('a failed access check', () => {
  test('names no paywall and offers no purchase', () => {
    render({
      content: makeContent({ priceCents: 900 }),
      hasAccess: false,
      accessCheckFailed: true,
    });
    expect(player().textContent).toContain("We couldn't check your access");
    expect(document.getElementById('purchase-label-check')).not.toBeNull();
    expect(document.getElementById('purchase-label-buy')).toBeNull();
    expect(document.querySelector(`.${PURCHASE_FORM}`)).toBeNull();
    expect(bodyText()).not.toContain('Purchase to watch');
  });
});

describe('a real lock names its real reason', () => {
  test('paid content still says purchase, with the purchase gate', () => {
    render({ content: makeContent(SELLABLE), hasAccess: false });
    expect(player().textContent).toContain('Purchase to watch');
    expect(document.getElementById('purchase-label-buy')).not.toBeNull();
    expect(document.querySelector(`.${PURCHASE_FORM}`)).not.toBeNull();
  });

  test('follower-gated content asks for a follow, not a purchase', () => {
    render({
      content: makeContent({ isFollowerGated: true }),
      hasAccess: false,
    });
    expect(player().textContent).toContain('Follow to unlock');
    expect(player().textContent).toContain('Follow to start watching.');
    expect(player().textContent).not.toContain('Purchase to watch');
  });

  test('team-only content says so', () => {
    render({ content: makeContent({ isTeamOnly: true }), hasAccess: false });
    expect(player().textContent).toContain('Team Only');
    expect(player().textContent).not.toContain('Purchase to watch');
  });

  test('tier-gated content asks for a subscription', () => {
    render({
      content: makeContent({
        isTierGated: true,
        includedInTierIds: ['tier-1'],
      }),
      hasAccess: false,
      requiresSubscription: true,
      hasSubscription: false,
      subscriptionCoversContent: false,
    });
    expect(player().textContent).toContain('Subscribe to Watch');
    expect(player().textContent).not.toContain('Purchase to watch');
  });

  test('a free lock with no named reason says access is required', () => {
    // e.g. a course-only practice: there is nothing to buy on this page.
    render({ content: makeContent(), hasAccess: false });
    expect(player().textContent).toContain('Access required');
    expect(player().textContent).not.toContain('Purchase to watch');
  });
});

describe('Buy only when a purchase opens the item (Codex-2hxff.14)', () => {
  const buyGate = () => document.getElementById('purchase-label-buy');
  const purchaseForm = () => document.querySelector(`.${PURCHASE_FORM}`);

  test('a price the seller has not put on sale offers no Buy', () => {
    render({ content: makeContent({ priceCents: 900 }), hasAccess: false });
    expect(buyGate()).toBeNull();
    expect(purchaseForm()).toBeNull();
    expect(player().textContent).toContain('Access required');
    expect(player().textContent).not.toContain('Purchase to watch');
  });

  test('a price below the checkout minimum offers no Buy', () => {
    render({
      content: makeContent({
        ...SELLABLE,
        priceCents: PRICE_LIMITS.MIN_CENTS - 1,
      }),
      hasAccess: false,
    });
    expect(buyGate()).toBeNull();
    expect(purchaseForm()).toBeNull();
  });

  test('a priced course-only item shows the course note in place of Buy', () => {
    render({
      content: makeContent({ ...SELLABLE, courseOnly: true }),
      hasAccess: false,
    });
    const title = document.getElementById('purchase-label-course');
    const gate = title?.closest('section');
    // Same markup as the team-only note: a title and a line, no link.
    expect(gate).toHaveClass('content-detail__purchase');
    expect(title).toHaveClass('content-detail__price-amount');
    expect(title?.textContent).toBe('Part of a course');
    expect(
      gate?.querySelector('.content-detail__price-label')?.textContent
    ).toBe('This lesson is available to people enrolled in its course.');
    expect(gate?.querySelector('a, button, form')).toBeNull();
    expect(buyGate()).toBeNull();
    expect(purchaseForm()).toBeNull();
    expect(player().textContent).toContain('Part of a course');
    expect(bodyText()).not.toContain('Purchase to watch');
  });

  test('an enrolled viewer sees no course note', () => {
    render({
      content: makeContent({ ...SELLABLE, courseOnly: true }),
      hasAccess: true,
    });
    expect(document.getElementById('purchase-label-course')).toBeNull();
    expect(purchaseForm()).toBeNull();
  });

  test('team-only content keeps its note and offers no Buy', () => {
    render({
      content: makeContent({ ...SELLABLE, isTeamOnly: true }),
      hasAccess: false,
    });
    expect(document.getElementById('purchase-label-team')).not.toBeNull();
    expect(buyGate()).toBeNull();
    expect(purchaseForm()).toBeNull();
  });

  test('followers-only content keeps its follow gate and offers no Buy', () => {
    render({
      content: makeContent({ ...SELLABLE, isFollowerGated: true }),
      hasAccess: false,
    });
    expect(document.getElementById('purchase-label-followers')).not.toBeNull();
    expect(buyGate()).toBeNull();
    expect(purchaseForm()).toBeNull();
  });

  describe('beside a subscription', () => {
    const tierGated = { requiresSubscription: true, hasSubscription: false };

    test('tier content that is also on sale offers the purchase', () => {
      render({
        content: makeContent({
          ...SELLABLE,
          isTierGated: true,
          includedInTierIds: ['tier-1'],
        }),
        hasAccess: false,
        ...tierGated,
      });
      expect(bodyText()).toContain('or purchase for');
      expect(purchaseForm()).not.toBeNull();
    });

    test('tier content with a price but not on sale offers no purchase', () => {
      render({
        content: makeContent({
          priceCents: 900,
          isTierGated: true,
          includedInTierIds: ['tier-1'],
        }),
        hasAccess: false,
        ...tierGated,
      });
      expect(document.getElementById('purchase-label-sub')).not.toBeNull();
      expect(bodyText()).not.toContain('or purchase for');
      expect(purchaseForm()).toBeNull();
    });

    test('orgless tier content, which no purchase opens, offers no purchase', () => {
      render({
        content: makeContent({
          ...SELLABLE,
          organizationId: null,
          isTierGated: true,
          includedInTierIds: ['tier-1'],
        }),
        hasAccess: false,
        ...tierGated,
      });
      expect(bodyText()).not.toContain('or purchase for');
      expect(purchaseForm()).toBeNull();
    });
  });

  describe('in the preview player', () => {
    const PREVIEW_URL = 'https://cdn.example.test/c1/preview/master.m3u8';
    let playSpy: ReturnType<typeof vi.spyOn> | null = null;

    // The view autoplays the preview, and jsdom's play() returns nothing, so
    // the player's `.catch` throws and it renders its error state instead of
    // the video. Resolve it, so the overlay these tests read is really there.
    beforeEach(() => {
      playSpy = vi
        .spyOn(HTMLMediaElement.prototype, 'play')
        .mockResolvedValue(undefined);
    });
    afterEach(() => {
      playSpy?.mockRestore();
      playSpy = null;
    });

    function withPreview(overrides: Record<string, unknown>): Content {
      return makeContent({
        mediaItem: {
          id: 'm1',
          durationSeconds: 754,
          thumbnailUrl: null,
          hlsPreviewUrl: PREVIEW_URL,
        },
        ...overrides,
      });
    }

    /** Let the player's async init settle, then play the clip to its end. */
    async function endPreview(): Promise<HTMLElement> {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const video = document.querySelector('.preview-player video');
      if (!video) throw new Error('no preview video rendered');
      video.dispatchEvent(new Event('ended'));
      flushSync();
      const overlay = document.querySelector<HTMLElement>(
        '.preview-player__overlay'
      );
      if (!overlay) throw new Error('no preview overlay rendered');
      expect(overlay.textContent).toContain('Preview ended');
      return overlay;
    }

    test('sellable content is offered for sale when the preview ends', async () => {
      render({ content: withPreview(SELLABLE), hasAccess: false });
      const overlay = await endPreview();
      expect(overlay.dataset.action).toBe('buy');
      expect(overlay.querySelector('form button')?.textContent?.trim()).toBe(
        'Purchase for £9.00'
      );
    });

    test.each([
      ['course-only', { courseOnly: true }],
      ['team-only', { isTeamOnly: true }],
      ['followers-only', { isFollowerGated: true }],
      ['not on sale', { isPurchasable: false }],
    ])('%s content is not offered for sale when the preview ends', async (_label, flags) => {
      render({
        content: withPreview({ ...SELLABLE, ...flags }),
        hasAccess: false,
      });
      const overlay = await endPreview();
      expect(overlay.querySelector('form')).toBeNull();
      expect(overlay.textContent).not.toContain('Purchase to Watch');
    });

    // The end screen says what the paywall under it says (Codex-2hxff.99):
    // the lock's line and the paywall's first action.
    describe('the end screen, beside a plan', () => {
      const PRO = {
        id: 'tier-pro',
        name: 'Pro',
        priceMonthly: 1200,
        sortOrder: 2,
      };
      const PREMIUM = {
        id: 'tier-premium',
        name: 'Premium',
        priceMonthly: 2000,
        sortOrder: 3,
      };
      const BASIC = {
        id: 'tier-basic',
        name: 'Basic',
        priceMonthly: 500,
        sortOrder: 1,
      };
      const plans = (
        currentPlan: { id: string; name: string } | null,
        status: 'loading' | 'ready' = 'ready'
      ) => ({
        tiers: [BASIC, PRO, PREMIUM],
        status,
        currentPlan,
        currentPeriodEnd: currentPlan ? '2026-11-12T09:00:00.000Z' : null,
      });
      const gatedPreview = (
        ids: string[],
        extra: Record<string, unknown> = {}
      ) => withPreview({ isTierGated: true, includedInTierIds: ids, ...extra });
      // The film travels to Pricing, so its plans are marked there (U10).
      const PRICING =
        '/pricing?for=morning-somatic-flow&returnTo=%2Fcontent%2Fmorning-somatic-flow';
      const line = (overlay: HTMLElement) =>
        overlay.querySelector('.preview-player__cta-description')?.textContent;

      test('signed in with no plan: the plan line, and Subscribe to pricing with the item marked', async () => {
        render({
          content: gatedPreview([PRO.id, PREMIUM.id]),
          hasAccess: false,
          requiresSubscription: true,
          hasSubscription: false,
          plans: plans(null),
        });
        const overlay = await endPreview();
        expect(overlay.dataset.action).toBe('plan');
        expect(line(overlay)).toBe('Included with Pro and above.');
        expect(
          overlay
            .querySelector('[data-testid="subscribe-button-subscribe"]')
            ?.getAttribute('href')
        ).toBe(PRICING);
        // "or purchase for" stays in the paywall (owner: "Plan button only").
        expect(overlay.querySelector('form')).toBeNull();
      });

      test('signed out: See plans with the item marked, and Sign in back to this page', async () => {
        render({
          content: gatedPreview([PRO.id, PREMIUM.id]),
          hasAccess: false,
          isAuthenticated: false,
          requiresSubscription: true,
          hasSubscription: false,
          plans: plans(null),
        });
        const overlay = await endPreview();
        const seePlans = overlay.querySelector('a.preview-player__cta-button');
        expect(seePlans?.textContent?.trim()).toBe('See plans');
        expect(seePlans?.getAttribute('href')).toBe(PRICING);
        const signIn = overlay.querySelector('.preview-player__cta-more a');
        expect(signIn?.textContent?.trim()).toBe('Sign in');
        expect(signIn?.getAttribute('href')).toBe(
          '/login?redirect=%2Fcontent%2Fmorning-somatic-flow'
        );
      });

      const member = (current: { id: string; name: string }) => {
        subscriptionRows.set('org-1', {
          organizationId: 'org-1',
          tier: { ...current, sortOrder: 1 },
          status: 'active',
          currentPeriodEnd: '2026-11-12T09:00:00.000Z',
          cancelAtPeriodEnd: false,
        });
        return plans(current);
      };
      const step = (overlay: HTMLElement) =>
        overlay.querySelector('[data-testid="subscribe-button-upgrade"]');

      test('on a plan every including plan beats on price: its line, and Upgrade to Watch', async () => {
        render({
          content: gatedPreview([PRO.id, PREMIUM.id]),
          hasAccess: false,
          requiresSubscription: true,
          hasSubscription: true,
          subscriptionCoversContent: false,
          plans: member({ id: BASIC.id, name: BASIC.name }),
        });
        const overlay = await endPreview();
        expect(overlay.dataset.action).toBe('plan');
        expect(line(overlay)).toBe(
          'Not in your Basic plan. Included with Pro and above.'
        );
        expect(step(overlay)?.textContent?.trim()).toBe(m.upgrade_cta_title());
        expect(step(overlay)?.getAttribute('href')).toBe(PRICING);
        // The words it ended on before, whatever the gate.
        expect(overlay.textContent).not.toContain(
          'Get full access to this content'
        );
      });

      test('on a plan a cheaper one beats: Change Plan, and Manage plan stays in the paywall', async () => {
        render({
          content: gatedPreview([BASIC.id, PREMIUM.id]),
          hasAccess: false,
          requiresSubscription: true,
          hasSubscription: true,
          subscriptionCoversContent: false,
          plans: member({ id: PRO.id, name: PRO.name }),
        });
        const overlay = await endPreview();
        expect(step(overlay)?.textContent?.trim()).toBe(
          m.subscription_change_tier()
        );
        expect(
          overlay.querySelector('[data-testid="subscribe-button-manage"]')
        ).toBeNull();
        expect(
          document
            .getElementById('purchase-label-sub')
            ?.closest('section')
            ?.querySelector('[data-testid="subscribe-button-manage"]')
        ).not.toBeNull();
      });

      test('while the plan names load: no line yet, never a stale one', async () => {
        render({
          content: gatedPreview([PRO.id]),
          hasAccess: false,
          requiresSubscription: true,
          plans: plans(null, 'loading'),
        });
        const overlay = await endPreview();
        expect(line(overlay)).toBeUndefined();
        expect(overlay.dataset.action).toBe('plan');
      });

      test('closed with no price: its line, and no button at all', async () => {
        render({
          content: gatedPreview([]),
          hasAccess: false,
          requiresSubscription: true,
          plans: plans(null),
        });
        const overlay = await endPreview();
        expect(overlay.dataset.action).toBe('none');
        expect(line(overlay)).toBe(m.unavailable_cta_description());
        expect(overlay.querySelector('form')).toBeNull();
        expect(overlay.querySelector('.preview-player__cta-button')).toBeNull();
        expect(
          overlay.querySelector('[data-testid="subscribe-button"]')
        ).toBeNull();
      });

      test('closed with a one-time price: Buy, as the paywall sells it', async () => {
        render({
          content: gatedPreview([], SELLABLE),
          hasAccess: false,
          requiresSubscription: true,
          plans: plans(null),
        });
        const overlay = await endPreview();
        expect(overlay.dataset.action).toBe('buy');
      });

      test('an item with no preview keeps the lock', () => {
        render({
          content: makeContent({
            isTierGated: true,
            includedInTierIds: [PRO.id],
          }),
          hasAccess: false,
          requiresSubscription: true,
          plans: plans(null),
        });
        expect(document.querySelector('.preview-player')).toBeNull();
        expect(
          player().querySelector('.content-detail__preview-cta')?.textContent
        ).toContain('Subscribe to Watch');
      });
    });

    test('free, signed out: Sign in to watch when the preview ends', async () => {
      render({
        content: withPreview({}),
        hasAccess: false,
        isAuthenticated: false,
      });
      const overlay = await endPreview();
      const cta = overlay.querySelector('a.preview-player__cta-button');
      expect(cta?.textContent?.trim()).toBe(
        m.content_detail_signin_watch_cta()
      );
      expect(cta?.getAttribute('href')).toBe('/login');
    });

    test('followers only, signed in: Follow when the preview ends', async () => {
      render({
        content: withPreview({ isFollowerGated: true }),
        hasAccess: false,
      });
      const overlay = await endPreview();
      expect(overlay.dataset.action).toBe('follow');
      expect(
        overlay
          .querySelector('button.preview-player__cta-button')
          ?.textContent?.trim()
      ).toBe(m.org_follow());
    });
  });
});

describe('withdrawn from sale, still the reader’s (Codex-ov2ii)', () => {
  const note = () => document.querySelector('[role="note"]');
  const buyGate = () => document.getElementById('purchase-label-buy');
  const purchaseForm = () => document.querySelector(`.${PURCHASE_FORM}`);

  test('a buyer is told it stays in their library, and sees Purchased', () => {
    render({
      content: makeContent(SELLABLE),
      hasAccess: true,
      withdrawnHeld: { by: 'purchase', until: null },
    });
    expect(note()?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'This is no longer on sale. It stays in your library because you bought it.'
    );
    expect(bodyText()).toContain(m.content_price_purchased());
  });

  test('a subscriber is told until when, and sees Included, never Purchased', () => {
    render({
      content: makeContent({
        isTierGated: true,
        includedInTierIds: ['tier-1'],
      }),
      hasAccess: true,
      withdrawnHeld: { by: 'subscription', until: '2026-11-12T09:00:00.000Z' },
    });
    expect(note()?.textContent).toContain(
      "It's included in your subscription until 12 November"
    );
    expect(bodyText()).toContain('Included');
    expect(bodyText()).not.toContain(m.content_price_purchased());
  });

  test('a course owner is told it stays in their course', () => {
    render({
      content: makeContent({ ...SELLABLE, courseOnly: true }),
      hasAccess: true,
      withdrawnHeld: { by: 'course', until: null },
    });
    expect(note()?.textContent).toContain(
      'It stays available as part of your course.'
    );
  });

  // An access refresh can come back denied after the page rendered (a refund
  // landing): the item is off sale, so the page must still offer nothing.
  test('offers no Buy even when access later reads denied', () => {
    render({
      content: makeContent(SELLABLE),
      hasAccess: false,
      withdrawnHeld: { by: 'purchase', until: null },
    });
    expect(buyGate()).toBeNull();
    expect(purchaseForm()).toBeNull();
  });

  test('an item on the storefront shows no note', () => {
    render({ content: makeContent(SELLABLE), hasAccess: true });
    expect(note()).toBeNull();
  });
});

// Stored text that failed to render used to leave a granted reader a page
// with no article and nothing said (Codex-uuz1g).
describe('a body that did not render', () => {
  const unavailable = () =>
    document.querySelector('.content-detail__body-unavailable');

  test('says it did not load, in the body’s place', () => {
    render({
      content: makeContent({ ...SELLABLE, contentType: 'written' }),
      hasAccess: true,
      contentBodyUnavailable: true,
    });
    expect(unavailable()?.textContent).toContain(
      "This text didn't load. Refresh the page to try again."
    );
  });

  test('a rendered body shows no such note', () => {
    render({
      content: makeContent({ ...SELLABLE, contentType: 'written' }),
      hasAccess: true,
      contentBodyHtml: '<p>The article.</p>',
      contentBodyUnavailable: false,
    });
    expect(unavailable()).toBeNull();
    expect(bodyText()).toContain('The article.');
  });
});

describe('paused by a payment dispute (Codex-2hxff.60)', () => {
  const anyGate = () => document.querySelector('.content-detail__purchase');
  const purchaseForm = () => document.querySelector(`.${PURCHASE_FORM}`);
  const subscribeButton = () =>
    document.querySelector('[data-testid="subscribe-button"]');
  const announcement = () =>
    document
      .querySelector('.content-detail__player-status')
      ?.textContent?.trim();

  test('a disputed buyer sees the notice in the player and no Buy below it', () => {
    render({
      content: makeContent(SELLABLE),
      hasAccess: false,
      revocationReason: 'purchase_dispute',
    });
    const overlay = player().querySelector('.access-revoked');
    expect(overlay?.getAttribute('data-reason')).toBe('purchase_dispute');
    expect(anyGate()).toBeNull();
    expect(purchaseForm()).toBeNull();
    expect(announcement()).toBe('Access paused.');
  });

  test('a disputed subscriber is offered no Subscribe, Upgrade or Buy', () => {
    render({
      content: makeContent({
        ...SELLABLE,
        isTierGated: true,
        includedInTierIds: ['tier-1'],
      }),
      hasAccess: false,
      requiresSubscription: true,
      hasSubscription: false,
      revocationReason: 'subscription_dispute',
    });
    expect(
      player().querySelector('.access-revoked')?.getAttribute('data-reason')
    ).toBe('subscription_dispute');
    expect(anyGate()).toBeNull();
    expect(subscribeButton()).toBeNull();
    expect(purchaseForm()).toBeNull();
    expect(announcement()).toBe('Access paused.');
  });

  test.each([
    ['purchase_dispute', m.access_paused_dispute_purchase()],
    ['subscription_dispute', m.access_paused_dispute_subscription()],
  ] as const)('a written item, with no player, shows the %s notice in the gate slot', (reason, line) => {
    render({
      content: makeContent({
        ...SELLABLE,
        contentType: 'written',
        mediaItem: null,
      }),
      contentBodyHtml: '<p>The first paragraph of the article.</p>',
      hasAccess: false,
      revocationReason: reason,
    });
    const gate = document
      .getElementById('purchase-label-dispute')
      ?.closest('.content-detail__purchase');
    expect(gate?.textContent).toContain(m.access_paused_dispute_title());
    expect(gate?.textContent).toContain(line);
    const support = gate?.querySelector('a');
    expect(support?.textContent?.trim()).toBe(m.access_contact_support());
    expect(support?.getAttribute('href')).toBe(
      'mailto:support@revelations.studio?subject=Access%20issue'
    );
    // The dispute section is the only gate, and the body lock agrees with it.
    expect(document.querySelectorAll('.content-detail__purchase')).toHaveLength(
      1
    );
    expect(purchaseForm()).toBeNull();
    expect(
      document.querySelector('.content-detail__body-lock-text')?.textContent
    ).toBe(m.access_paused_dispute_title());
  });

  // Owner decision 2026-10-24: a course lesson keeps the notice while the
  // course purchase or the course subscription is disputed. The stream names
  // the dispute for a course-only item, and the notice must win over the
  // course note, which would otherwise say "Part of a course" to someone who
  // owns the course.
  describe('a course lesson', () => {
    const courseLesson = (overrides: Record<string, unknown> = {}) =>
      makeContent({ ...SELLABLE, courseOnly: true, ...overrides });
    const journeyLink = { title: 'Rootwork', salesHref: '/journeys/rootwork' };

    test.each([
      'purchase_dispute',
      'subscription_dispute',
    ] as const)('a video lesson under a %s shows the notice, not the course note', (reason) => {
      render({
        content: courseLesson(),
        hasAccess: false,
        revocationReason: reason,
        journeyLink,
      });
      expect(
        player().querySelector('.access-revoked')?.getAttribute('data-reason')
      ).toBe(reason);
      expect(player().textContent).not.toContain('Part of a course');
      expect(document.getElementById('purchase-label-course')).toBeNull();
      expect(anyGate()).toBeNull();
      expect(purchaseForm()).toBeNull();
      expect(subscribeButton()).toBeNull();
      expect(announcement()).toBe('Access paused.');
    });

    test.each([
      ['purchase_dispute', m.access_paused_dispute_purchase()],
      ['subscription_dispute', m.access_paused_dispute_subscription()],
    ] as const)('a written lesson under a %s shows the notice in the gate slot', (reason, line) => {
      render({
        content: courseLesson({ contentType: 'written', mediaItem: null }),
        contentBodyHtml: '<p>The first paragraph of the lesson.</p>',
        hasAccess: false,
        revocationReason: reason,
        journeyLink,
      });
      const gates = document.querySelectorAll('.content-detail__purchase');
      expect(gates).toHaveLength(1);
      expect(gates[0]?.textContent).toContain(line);
      expect(document.getElementById('purchase-label-course')).toBeNull();
      expect(purchaseForm()).toBeNull();
      expect(subscribeButton()).toBeNull();
      expect(
        document.querySelector('.content-detail__body-lock-text')?.textContent
      ).toBe(m.access_paused_dispute_title());
    });
  });
});

describe('the paywall names the plans that include it (Codex-2hxff.91)', () => {
  // The buyer mockup's org: Basic £5, Pro £12, Premium £20 a month.
  const BASIC = {
    id: 'tier-basic',
    name: 'Basic',
    priceMonthly: 500,
    sortOrder: 1,
  };
  const PRO = { id: 'tier-pro', name: 'Pro', priceMonthly: 1200, sortOrder: 2 };
  const PREMIUM = {
    id: 'tier-premium',
    name: 'Premium',
    priceMonthly: 2000,
    sortOrder: 3,
  };
  const TIERS = [BASIC, PRO, PREMIUM];
  const gated = (ids: string[], extra: Record<string, unknown> = {}) =>
    makeContent({ isTierGated: true, includedInTierIds: ids, ...extra });
  const plansFor = (
    currentPlan: { id: string; name: string } | null,
    status: 'loading' | 'ready' | 'failed' = 'ready'
  ) => ({
    tiers: TIERS,
    status,
    currentPlan,
    currentPeriodEnd: currentPlan ? '2026-11-12T09:00:00.000Z' : null,
  });
  const subGate = () =>
    document.getElementById('purchase-label-sub')?.closest('section');
  const lockText = () =>
    player().querySelector('.content-detail__preview-cta')?.textContent ?? '';
  const line = () =>
    document.querySelector('[data-testid="plan-paywall-line"]')?.textContent;
  const timing = () =>
    document.querySelector('[data-testid="plan-paywall-timing"]')?.textContent;

  test('signed out: names the plans and the cheapest price, with See plans and Sign in', () => {
    render({
      content: gated([PRO.id, PREMIUM.id]),
      hasAccess: false,
      isAuthenticated: false,
      requiresSubscription: true,
      hasSubscription: false,
      plans: plansFor(null),
    });
    expect(lockText()).toContain('Subscribe to Watch');
    expect(lockText()).toContain('Included with Pro and above.');
    expect(line()).toBe('Included with Pro and above, from £12.00 a month.');
    const seePlans = [...(subGate()?.querySelectorAll('a') ?? [])].find(
      (a) => a.textContent?.trim() === 'See plans'
    );
    // The film travels to Pricing, so its plans are marked there (U10).
    expect(seePlans?.getAttribute('href')).toBe(
      '/pricing?for=morning-somatic-flow&returnTo=%2Fcontent%2Fmorning-somatic-flow'
    );
    expect(subGate()?.textContent).toContain('Sign in');
    expect(subGate()?.textContent).not.toContain('Sign in to purchase');
  });

  test('a scattered set is named in full, cheapest first', () => {
    render({
      content: gated([PREMIUM.id, BASIC.id]),
      hasAccess: false,
      isAuthenticated: false,
      requiresSubscription: true,
      plans: plansFor(null),
    });
    expect(line()).toBe('Included with Basic and Premium, from £5.00 a month.');
  });

  test('signed in with no plan: the same line, and the purchase beside it', () => {
    render({
      content: gated([PRO.id, PREMIUM.id], SELLABLE),
      hasAccess: false,
      requiresSubscription: true,
      hasSubscription: false,
      plans: plansFor(null),
    });
    expect(line()).toBe('Included with Pro and above, from £12.00 a month.');
    expect(bodyText()).toContain('or purchase for £9.00');
    expect(document.querySelector(`.${PURCHASE_FORM}`)).not.toBeNull();
  });

  test('on a plan that is not included, with every including plan dearer: Upgrade', () => {
    render({
      content: gated([PRO.id, PREMIUM.id]),
      hasAccess: false,
      requiresSubscription: true,
      hasSubscription: true,
      subscriptionCoversContent: false,
      plans: plansFor({ id: BASIC.id, name: BASIC.name }),
    });
    expect(lockText()).toContain('Upgrade to Watch');
    expect(lockText()).toContain(
      'Not in your Basic plan. Included with Pro and above.'
    );
    expect(line()).toBe(
      "Your Basic plan doesn't include this. It's included with Pro and above, from £12.00 a month."
    );
    expect(timing()).toBeUndefined();
  });

  test('on a dearer plan a cheaper one beats: Change plan, with when each starts', () => {
    // Winter Light: in Basic and Premium, not Pro. Premium starts now; Basic
    // waits for the end of Pro's period (Codex-2hxff.16, flipping U12).
    render({
      content: gated([BASIC.id, PREMIUM.id]),
      hasAccess: false,
      requiresSubscription: true,
      hasSubscription: true,
      subscriptionCoversContent: false,
      plans: plansFor({ id: PRO.id, name: PRO.name }),
    });
    expect(lockText()).toContain('Change plan to watch');
    expect(lockText()).toContain(
      'Not in your Pro plan. Included with Basic and Premium.'
    );
    expect(line()).toBe(
      "Your Pro plan doesn't include this. It's included with Basic (£5.00 a month) and Premium (£20.00 a month)."
    );
    expect(timing()).toBe(
      m.change_plan_cta_timing({
        upgradePlans: 'Premium',
        downgradePlans: 'Basic',
        currentPlan: 'Pro',
        date: formatSentenceDate('2026-11-12T09:00:00.000Z'),
      })
    );
  });

  test('a cheaper plan alone: Change plan, starting at the period end, the plan kept until then', () => {
    render({
      content: gated([BASIC.id]),
      hasAccess: false,
      requiresSubscription: true,
      hasSubscription: true,
      plans: plansFor({ id: PREMIUM.id, name: PREMIUM.name }),
    });
    expect(timing()).toBe(
      m.change_plan_cta_timing_downgrade({
        downgradePlans: 'Basic',
        currentPlan: 'Premium',
        date: formatSentenceDate('2026-11-12T09:00:00.000Z'),
      })
    );
  });

  test('already moving to a plan that includes it: when it opens, and the plan that opens it now (Codex-2hxff.16)', () => {
    // Winter Light (Basic, Premium); Pro member moving to Basic.
    const date = formatSentenceDate('2026-11-12T00:00:00.000Z');
    render({
      content: gated([BASIC.id, PREMIUM.id]),
      hasAccess: false,
      requiresSubscription: true,
      hasSubscription: true,
      subscriptionCoversContent: false,
      plans: {
        ...plansFor({ id: PRO.id, name: PRO.name }),
        pendingPlan: {
          id: BASIC.id,
          name: BASIC.name,
          effectiveAt: '2026-11-12T00:00:00.000Z',
        },
      },
    });
    expect(lockText()).toContain('Change plan to watch');
    expect(lockText()).toContain(
      m.plan_cta_moving_short({ currentPlan: 'Pro', date })
    );
    expect(line()).toBe(
      m.change_plan_cta_moving({ targetPlan: 'Basic', date })
    );
    expect(timing()).toBe(
      m.change_plan_cta_moving_now({ upgradePlans: 'Premium', price: '£20.00' })
    );
  });

  test('while the plans load: the title, and a skeleton for the plan line', () => {
    render({
      content: gated([PRO.id]),
      hasAccess: false,
      requiresSubscription: true,
      plans: plansFor(null, 'loading'),
    });
    expect(subGate()?.textContent).toContain('Subscribe to Watch');
    expect(line()).toBeUndefined();
    expect(subGate()?.querySelector('.skeleton--plan-line')).not.toBeNull();
    expect(player().querySelector('.skeleton--plan-line')).not.toBeNull();
  });

  test('the plans failed to load: no plan named, still a way to subscribe', () => {
    render({
      content: gated([PRO.id]),
      hasAccess: false,
      requiresSubscription: true,
      plans: plansFor(null, 'failed'),
    });
    expect(subGate()?.textContent).toContain(
      'Subscribe to get access to this content'
    );
  });

  describe('closed: gated with no plan anyone can join (U11)', () => {
    test('with no price: Not available right now, and nothing to subscribe to or buy', () => {
      render({
        content: gated([]),
        hasAccess: false,
        requiresSubscription: true,
        plans: plansFor(null),
      });
      const gate = document
        .getElementById('purchase-label-closed')
        ?.closest('section');
      expect(gate?.textContent).toContain('Not available right now');
      expect(gate?.textContent).toContain(
        'No plan includes this at the moment.'
      );
      expect(lockText()).toContain('Not available right now');
      expect(subGate()).toBeUndefined();
      expect(bodyText()).not.toContain('See plans');
      expect(bodyText()).not.toContain('Subscribe');
      expect(document.querySelector(`.${PURCHASE_FORM}`)).toBeNull();
    });

    test('in no plan, even while the plan list is still loading', () => {
      // No tick needs no list to call: never a subscribe offer.
      render({
        content: gated([]),
        hasAccess: false,
        requiresSubscription: true,
        plans: plansFor(null, 'loading'),
      });
      expect(document.getElementById('purchase-label-closed')).not.toBeNull();
    });

    test('ticked only on a plan nobody can join any more', () => {
      render({
        content: gated(['tier-retired']),
        hasAccess: false,
        requiresSubscription: true,
        plans: plansFor(null),
      });
      expect(document.getElementById('purchase-label-closed')).not.toBeNull();
      expect(subGate()).toBeUndefined();
    });

    test('with a one-time price: sold like any paid film, with no subscribe option', () => {
      render({
        content: gated([], SELLABLE),
        hasAccess: false,
        requiresSubscription: true,
        plans: plansFor(null),
      });
      expect(document.getElementById('purchase-label-buy')).not.toBeNull();
      expect(document.querySelector(`.${PURCHASE_FORM}`)).not.toBeNull();
      expect(subGate()).toBeUndefined();
      expect(document.getElementById('purchase-label-closed')).toBeNull();
      expect(bodyText()).not.toContain('Subscribe to Watch');
    });

    test('a buyer who holds it gets no gate at all', () => {
      render({
        content: gated([]),
        hasAccess: true,
        requiresSubscription: true,
        plans: plansFor(null),
      });
      expect(document.getElementById('purchase-label-closed')).toBeNull();
    });
  });

  test('a row without the plan set (an older content-api) is never called closed', () => {
    render({
      content: makeContent({ isTierGated: true, includedInTierIds: undefined }),
      hasAccess: false,
      requiresSubscription: true,
      plans: plansFor(null),
    });
    expect(document.getElementById('purchase-label-closed')).toBeNull();
    expect(subGate()?.textContent).toContain('Subscribe to Watch');
  });
});

describe('checkout help (Codex-2hxff.60)', () => {
  test('the third failed checkout links to the platform support address', () => {
    render({
      content: makeContent(SELLABLE),
      hasAccess: false,
      formResult: { checkoutError: 'Your card was declined.', retryCount: 3 },
    });
    const link = document.querySelector<HTMLAnchorElement>(
      '.content-detail__purchase-error-escalation a'
    );
    expect(link?.getAttribute('href')).toBe(
      'mailto:support@revelations.studio?subject=Checkout%20help'
    );
  });
});

describe('the picture (Codex-une9r)', () => {
  const CUSTOM = 'https://cdn.example.test/c1/thumbnail/lg.webp';
  const POSTER = 'https://cdn.example.test/u1/media-thumbnails/m1/lg.webp';
  const ogImage = () =>
    document.head
      .querySelector('meta[property="og:image"]')
      ?.getAttribute('content');
  const imageSources = () =>
    [...document.querySelectorAll('img')].map((img) => img.getAttribute('src'));

  test('the creator’s custom thumbnail wins over the video poster, on the page and in og:image', () => {
    render({
      content: makeContent({
        thumbnailUrl: CUSTOM,
        mediaItem: { id: 'm1', durationSeconds: 754, thumbnailUrl: POSTER },
      }),
    });
    expect(ogImage()).toBe(CUSTOM);
    expect(imageSources()).toContain(CUSTOM);
    expect(imageSources()).not.toContain(POSTER);
  });

  test('the poster still shows when there is no custom thumbnail', () => {
    render({
      content: makeContent({
        thumbnailUrl: null,
        mediaItem: { id: 'm1', durationSeconds: 754, thumbnailUrl: POSTER },
      }),
    });
    expect(ogImage()).toBe(POSTER);
    expect(imageSources()).toContain(POSTER);
  });

  test("the audio card's picture is sized for the 12rem-tall card it covers, not only the column (Codex-kk9nv.3)", () => {
    // A 2.4:1 picture covering a card at least 12rem tall is drawn 28.8rem
    // wide on a phone, past the column; declared as the column it was 0.63x.
    const WIDE =
      'https://cdn.example.test/c1/thumbnail/2400x1000-0a1b2c3d/md.webp';
    render({
      content: makeContent({ contentType: 'audio', thumbnailUrl: WIDE }),
      hasAccess: false,
    });
    expect(
      document
        .querySelector('.content-detail__audio-locked-image')
        ?.getAttribute('sizes')
    ).toBe(
      '(min-width: 60rem) 58rem, (min-width: 30.8rem) calc(100vw - 2rem), 28.8rem'
    );
  });

  describe('the head preloads the file the page draws (Codex-kk9nv.3)', () => {
    const SIZED =
      'https://cdn.example.test/c1/thumbnail/2400x1000-0a1b2c3d/md.webp';
    const preload = () =>
      document.head.querySelector('link[rel="preload"][as="image"]');

    test("for the audio card: the card's own src, srcset and sizes, so it is fetched once", () => {
      render({
        content: makeContent({ contentType: 'audio', thumbnailUrl: SIZED }),
        hasAccess: false,
      });
      const img = document.querySelector('.content-detail__audio-locked-image');
      const link = preload();
      expect(img?.getAttribute('srcset')).toBeTruthy();
      expect(link?.getAttribute('href')).toBe(img?.getAttribute('src'));
      expect(link?.getAttribute('imagesrcset')).toBe(
        img?.getAttribute('srcset')
      );
      expect(link?.getAttribute('imagesizes')).toBe(img?.getAttribute('sizes'));
    });

    test('for a video: the one largest file its poster uses, with no srcset', () => {
      render({ content: makeContent({ thumbnailUrl: SIZED }) });
      expect(preload()?.getAttribute('href')).toBe(
        SIZED.replace('/md.webp', '/xl.webp')
      );
      expect(preload()?.hasAttribute('imagesrcset')).toBe(false);
    });

    test('for an audio page whose access is still loading: nothing, since either file may follow', () => {
      render({
        content: makeContent({ contentType: 'audio', thumbnailUrl: SIZED }),
        accessLoading: true,
      });
      expect(preload()).toBeNull();
    });
  });

  test('the structured data names the same file as og:image, not the one the page drew', () => {
    const SIZED =
      'https://cdn.example.test/c1/thumbnail/2400x1350-0a1b2c3d/md.webp';
    render({ content: makeContent({ thumbnailUrl: SIZED }) });
    const jsonLd = JSON.parse(
      document.head.querySelector('script[type="application/ld+json"]')
        ?.textContent ?? '{}'
    );
    expect(ogImage()).toBe(SIZED.replace('/md.webp', '/xl.webp'));
    expect(jsonLd.image).toBe(ogImage());
    expect(jsonLd.thumbnailUrl).toBe(ogImage());
  });
});

describe('the studio preview of the creator’s own piece (Codex-a6ofh.2.11)', () => {
  const HANDED_IN = 'test-preview-player';
  const handedIn = () =>
    createRawSnippet(() => ({
      render: () => `<div class="${HANDED_IN}"></div>`,
    }));
  const BODY = `<p>${'Every word of the draft. '.repeat(120)}</p>`;
  const article = () =>
    makeContent({
      contentType: 'written',
      mediaItem: null,
      organizationId: null,
    });

  beforeEach(async () => {
    mockVideoPlayer.mockClear();
    const { updateLocalProgress } = await import('$lib/collections/progress');
    vi.mocked(updateLocalProgress).mockClear();
  });

  test('a video plays in the player handed in, and the content player never loads', async () => {
    render({
      content: makeContent(),
      hasAccess: true,
      streamingUrl: 'https://stream.test/master.m3u8',
      preview: true,
      player: handedIn(),
    });
    await vi.dynamicImportSettled();
    flushSync();

    expect(player().querySelector(`.${HANDED_IN}`)).not.toBeNull();
    expect(mockVideoPlayer).not.toHaveBeenCalled();
  });

  test('calibration: with no player handed in, the same page plays the content player', async () => {
    render({
      content: makeContent(),
      hasAccess: true,
      streamingUrl: 'https://stream.test/master.m3u8',
    });
    await vi.dynamicImportSettled();
    flushSync();

    expect(mockVideoPlayer).toHaveBeenCalled();
  });

  test('an audio piece plays in it too, in the audio card’s place', () => {
    render({
      content: makeContent({ contentType: 'audio' }),
      hasAccess: true,
      preview: true,
      player: handedIn(),
    });

    const slot = document.querySelector('.content-detail__player--audio');
    expect(slot?.querySelector(`.${HANDED_IN}`)).not.toBeNull();
  });

  test('it gives search engines nothing: noindex, no canonical, no share tags, no structured data', () => {
    render({
      content: makeContent(),
      hasAccess: true,
      preview: true,
      player: handedIn(),
    });

    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute('content')
    ).toBe('noindex');
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.head.querySelector('meta[property="og:title"]')).toBeNull();
    expect(
      document.head.querySelector('script[type="application/ld+json"]')
    ).toBeNull();
  });

  test('calibration: the public page keeps its canonical and structured data, unmarked', () => {
    render({ content: makeContent(), hasAccess: true });

    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
    expect(document.head.querySelector('link[rel="canonical"]')).not.toBeNull();
    expect(
      document.head.querySelector('script[type="application/ld+json"]')
    ).not.toBeNull();
  });

  test('an article shows all its words and saves no reading progress', async () => {
    const { updateLocalProgress } = await import('$lib/collections/progress');
    render({
      content: article(),
      hasAccess: true,
      contentBodyHtml: BODY,
      preview: true,
    });
    window.dispatchEvent(new Event('scroll'));
    flushSync();

    expect(bodyText()).toContain('Every word of the draft.');
    expect(updateLocalProgress).not.toHaveBeenCalled();
  });

  test('calibration: the public page saves the reader’s progress as it opens', async () => {
    const { updateLocalProgress } = await import('$lib/collections/progress');
    render({ content: article(), hasAccess: true, contentBodyHtml: BODY });

    expect(updateLocalProgress).toHaveBeenCalled();
  });

  test('it neither announces an unlock nor says the creator bought it', () => {
    render({
      content: makeContent(SELLABLE),
      hasAccess: true,
      preview: true,
      player: handedIn(),
    });

    expect(
      document
        .querySelector('.content-detail__player-status')
        ?.textContent?.trim()
    ).toBe('');
    expect(bodyText()).not.toContain(m.content_price_purchased());
  });

  test('calibration: on the public page a buyer is told both', () => {
    render({ content: makeContent(SELLABLE), hasAccess: true });

    expect(
      document
        .querySelector('.content-detail__player-status')
        ?.textContent?.trim()
    ).not.toBe('');
    expect(bodyText()).toContain(m.content_price_purchased());
  });
});

describe('the piece look (Codex-4mxee.9.2; prototype H, kit/piece.js)', () => {
  const actionNames = () =>
    [...document.querySelectorAll('.piece-actions button')].map((b) =>
      b.textContent?.trim()
    );

  test('one hero, the title, its kind and length, one row of actions', () => {
    render({ content: makeContent(), hasAccess: true, look: 'piece' });
    expect(
      document.querySelector('[data-look="piece"] .pc-grid')
    ).not.toBeNull();
    expect(
      document.querySelectorAll('.pc-col .content-detail__player')
    ).toHaveLength(1);
    expect(document.querySelector('h1.pc-title')?.textContent).toBe(
      'Morning Somatic Flow'
    );
    expect(document.querySelector('.pc-meta')?.textContent).toContain(
      'Video, 12 min'
    );
    // No Saved (signed out) and nothing to play yet: Share alone.
    expect(actionNames()).toEqual(['Share']);
  });

  test('the gate keeps its place and its offer, after the actions', () => {
    render({ content: makeContent(SELLABLE), hasAccess: false, look: 'piece' });
    const actions = document.querySelector('.piece-actions');
    const form = document.querySelector(`.${PURCHASE_FORM}`);
    expect(actions && form).toBeTruthy();
    expect(actions?.compareDocumentPosition(form as Node) ?? 0).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  test('About is a box with "more", and opened it names the maker', () => {
    render({
      content: makeContent(),
      hasAccess: true,
      look: 'piece',
      bio: { name: 'Luzura', text: 'Keeps the old ways.' },
    });
    const more =
      document.querySelector<HTMLButtonElement>('.piece-about__more');
    expect(more?.textContent?.trim()).toBe('more');
    expect(bodyText()).not.toContain('Keeps the old ways.');
    more?.click();
    flushSync();
    expect(bodyText()).toContain('Keeps the old ways.');
    expect(more?.getAttribute('aria-expanded')).toBe('true');
  });

  test('Up next and More sit beside it, in the page’s aside', () => {
    render({
      content: makeContent(),
      hasAccess: true,
      look: 'piece',
      aside: createRawSnippet(() => ({
        render: () => '<p class="test-aside">More</p>',
      })),
    });
    expect(document.querySelector('aside.pc-aside .test-aside')).not.toBeNull();
  });

  test('a locked film shows its still and one glass pill; the press plays the preview', () => {
    // jsdom has no scrollIntoView; the press brings the hero into view.
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    render({
      content: makeContent({
        ...SELLABLE,
        mediaItem: {
          id: 'm1',
          durationSeconds: 754,
          thumbnailUrl: null,
          hlsPreviewUrl: 'https://cdn.test/p.m3u8',
        },
      }),
      hasAccess: false,
      look: 'piece',
    });
    const pill = document.querySelector<HTMLButtonElement>(
      '.pc-preview-start__pill'
    );
    expect(pill?.textContent?.trim()).toBe('Play a 30-second preview');
    expect(document.querySelector('.preview-player')).toBeNull();
    pill?.click();
    flushSync();
    expect(document.querySelector('.preview-player')).not.toBeNull();
    expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' });
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  test('while access is read, the film keeps its picture, not a grey box', () => {
    const waiting = {
      content: makeContent({ thumbnailUrl: 'https://cdn.test/still.jpg' }),
      hasAccess: true,
      accessLoading: true,
    };
    render({ ...waiting, look: 'piece' });
    expect(
      document.querySelector('[data-pc="hero-waiting"] img')
    ).not.toBeNull();
    expect(
      document.querySelector('.content-detail__player-skeleton')
    ).toBeNull();
  });

  // H's crumb (kit/piece.js `crumb`): the portal, then the kind; else the
  // topic. A piece in a portal names its topic in the meta line instead.
  const RITUAL = { name: 'Ritual', href: '/topics/ritual' };
  const words = (selector: string) =>
    document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

  test('a piece in a portal: the crumb names the portal, the meta line its topic', () => {
    render({
      content: makeContent(),
      hasAccess: true,
      look: 'piece',
      topic: RITUAL,
      journeyLink: { title: 'Bone Deep', salesHref: '/journeys/bone-deep' },
    });
    expect(words('.pc-crumb')).toBe('Bone Deep › Video');
    expect(words('.pc-meta')).toContain('Video, 12 min, in Ritual');
    expect(
      document
        .querySelector('.pc-meta a[data-pc="topic"]')
        ?.getAttribute('href')
    ).toBe('/topics/ritual');
  });

  test('a piece in no portal: the crumb names its topic, linked; the meta line does not', () => {
    render({
      content: makeContent(),
      hasAccess: true,
      look: 'piece',
      topic: RITUAL,
    });
    expect(
      document
        .querySelector('.pc-crumb a[data-pc="topic"]')
        ?.getAttribute('href')
    ).toBe('/topics/ritual');
    expect(words('.pc-crumb')).toBe('Ritual');
    expect(words('.pc-meta')).not.toContain('in Ritual');
  });

  test('until the course read lands, the crumb keeps its line and names nothing', () => {
    render({
      content: makeContent(),
      hasAccess: true,
      look: 'piece',
      topic: RITUAL,
      journeyPending: true,
    });
    expect(document.querySelector('[data-pc="crumb-waiting"]')).not.toBeNull();
    expect(document.querySelector('a[data-pc="topic"]')).toBeNull();
  });

  test('the piece look draws no Bought badge (H); the default look keeps it', () => {
    render({ content: makeContent(SELLABLE), hasAccess: true, look: 'piece' });
    expect(document.querySelector('.pc-meta .price-badge')).toBeNull();
    expect(document.querySelector('.pc-meta')?.textContent).not.toContain(
      'Bought'
    );
    if (component) unmount(component);
    component = null;
    document.body.innerHTML = '';
    render({ content: makeContent(SELLABLE), hasAccess: true });
    expect(document.querySelector('.price-badge')).not.toBeNull();
  });

  test('the default look still waits on its skeleton', () => {
    render({
      content: makeContent({ thumbnailUrl: 'https://cdn.test/still.jpg' }),
      hasAccess: true,
      accessLoading: true,
    });
    expect(document.querySelector('[data-pc="hero-waiting"]')).toBeNull();
    expect(
      document.querySelector('.content-detail__player-skeleton')
    ).not.toBeNull();
  });

  test('the default look draws none of it', () => {
    render({ content: makeContent(), hasAccess: true });
    expect(document.querySelector('.pc-grid')).toBeNull();
    expect(document.querySelector('.piece-actions')).toBeNull();
  });
});
