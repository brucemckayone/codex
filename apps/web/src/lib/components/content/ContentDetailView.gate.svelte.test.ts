/**
 * Today's page says, for every piece and every person, what the table in
 * `$lib/piece/__fixtures__/gate-table.ts` says it does. It was run against the
 * page as it was before `pieceGate`, and then against the page that asks it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PIECES, PLANS, ROWS } from '$lib/piece/__fixtures__/gate-table';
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
vi.mock('$lib/collections', async (importOriginal) => ({
  ...(await importOriginal<typeof import('$lib/collections')>()),
  subscriptionCollection: { state: new Map(), update: vi.fn() },
}));
vi.mock('$lib/remote/account.remote', () => ({ openBillingPortal: vi.fn() }));
vi.mock('$lib/collections/progress', () => ({ updateLocalProgress: vi.fn() }));
vi.mock('$lib/components/VideoPlayer/VideoPlayer.svelte', () => ({
  default: vi.fn(),
}));
vi.mock('$lib/components/AudioPlayer', () => ({ AudioPlayer: () => {} }));

import ContentDetailView from './ContentDetailView.svelte';

type Props = Parameters<typeof ContentDetailView>[1];

const WORDS = 'Every word of it.';

let component: ReturnType<typeof mount> | null = null;

afterEach(async () => {
  await vi.dynamicImportSettled();
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

/** Which panel the page shows, by the id of its label. */
const PANELS: Record<string, string> = {
  dispute: 'paused',
  check: 'checkFailed',
  team: 'team',
  course: 'portalOnly',
  followers: 'followers',
  closed: 'closed',
  sub: 'plan',
  buy: 'buy',
  free: 'signIn',
};

/** What somebody looking at the page is told. */
function shown(): string {
  const labels = [...document.querySelectorAll('[id^="purchase-label-"]')];
  // One reason, or none: never two.
  expect(labels.length).toBeLessThanOrEqual(1);
  if (labels.length) {
    const said = PANELS[labels[0].id.replace('purchase-label-', '')];
    const buy = !!document.querySelector('.content-detail__or-divider');
    return buy ? `${said}+buy` : said;
  }
  const text = document.body.textContent ?? '';
  if (text.includes(m.access_paused_dispute_title())) return 'paused';
  // Let in: its words are on the page, or it says it is not ready to play.
  if (
    text.includes(WORDS) ||
    text.includes(m.content_detail_unplayable_watch())
  )
    return 'open';
  return 'locked';
}

describe('today’s page, every piece against everybody', () => {
  it.each(ROWS)('$piece, $who: $today', ({ piece, person, today }) => {
    const over = PIECES[piece];
    const { hasAccess = false, ...facts } = person.facts;
    component = mount(ContentDetailView, {
      target: document.body,
      props: {
        content: {
          id: 'c1',
          title: 'Morning Somatic Flow',
          slug: 'morning-somatic-flow',
          contentType: 'video',
          description: 'A gentle start.',
          organizationId: 'org-1',
          priceCents: null,
          isPurchasable: false,
          courseOnly: false,
          isTierGated: false,
          includedInTierIds: [],
          isFollowerGated: false,
          isTeamOnly: false,
          mediaItem: { id: 'm1', durationSeconds: 754, thumbnailUrl: null },
          ...over,
        },
        contentBodyHtml:
          hasAccess && over.contentType === 'written'
            ? `<p>${WORDS}</p>`
            : null,
        hasAccess,
        streamingUrl: null,
        waveformUrl: null,
        progress: null,
        isAuthenticated: true,
        formResult: null,
        creatorName: 'Luzura',
        titleSuffix: 'MARROW',
        requiresSubscription: !!over.isTierGated,
        hasSubscription: !!person.hasSubscription,
        plans: PLANS,
        purchaseForm: createRawSnippet(() => ({
          render: () => '<form></form>',
        })),
        ...facts,
      } as unknown as Props,
    });
    flushSync();
    expect(shown()).toBe(today);
  });
});
