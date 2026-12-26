/**
 * After paying, what somebody holds is read again exactly when it has to be:
 * once, where they landed before our record of it and it became theirs while
 * they were there; and never where they landed after it. Held here on TODAY'S
 * three pages. A look's pages ask through the same arrivals.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { invalidateMock, refreshMock, at } = vi.hoisted(() => ({
  invalidateMock: vi.fn((_: string): Promise<void> => Promise.resolve()),
  refreshMock: vi.fn(() => Promise.resolve(true)),
  at: {
    page: {
      url: new URL('http://space.test/journeys/bone-deep/checkout/success'),
      params: { journeySlug: 'bone-deep' },
      data: {} as { org?: { id: string; slug: string } },
    },
  },
}));
vi.mock('$app/navigation', () => ({ invalidate: invalidateMock }));
vi.mock('$app/state', () => at);
vi.mock('$lib/collections', () => ({
  invalidateCollection: vi.fn(() => Promise.resolve()),
  loadSubscriptionFromServer: vi.fn(() => Promise.resolve()),
}));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: { refresh: refreshMock },
}));

import CheckoutSuccess from '$lib/components/ui/CheckoutSuccess/CheckoutSuccess.svelte';
import PortalSuccess from '../../routes/_org/[slug]/(space)/journeys/[journeySlug]/checkout/success/JourneyCheckoutSuccess.svelte';
import SubscriptionSuccess from '../../routes/_org/[slug]/(space)/subscription/success/SubscriptionSuccess.svelte';

const ORG = { id: 'org-1', slug: 'space' };
const DASHBOARD = '/journeys/bone-deep/dashboard';
const ONCE = [{ id: 'org-1', slug: 'space' }, ['standing']];

let component: ReturnType<typeof mount> | null = null;
let props = $state<Record<string, unknown>>({});
function open(page: unknown, first: Record<string, unknown>) {
  props = first;
  component = mount(page as never, {
    target: document.body,
    props: props as never,
  });
  flushSync();
}
function leave() {
  if (component) unmount(component);
  component = null;
}
/** The next answer of the load, as a check brings it. */
async function brings(next: Record<string, unknown>) {
  Object.assign(props, next);
  flushSync();
  await vi.dynamicImportSettled();
}

beforeEach(() => {
  at.page.data = { org: ORG };
  history.replaceState(null, '', '/journeys/bone-deep/checkout/success');
});
afterEach(async () => {
  leave();
  await vi.dynamicImportSettled();
  document.body.innerHTML = '';
  refreshMock.mockClear();
});

describe('a portal: the load sends them inside, and the page never says that it is theirs', () => {
  const WAITING = {
    courseTitle: 'Bone Deep',
    dashboardPath: DASHBOARD,
    checkoutPath: '/journeys/bone-deep/checkout',
    libraryPath: '/library',
    arrivedFromStripe: true,
    duplicate: null,
    inactive: false,
    notRecorded: null,
  };
  /** As Kit does it: the address is the new one, and then the old page goes. */
  async function goTo(path: string) {
    history.replaceState(null, '', path);
    leave();
    await vi.dynamicImportSettled();
  }

  test('they waited, and were sent inside: read again, once', async () => {
    open(PortalSuccess, { data: WAITING });
    await brings({ data: { ...WAITING } });
    await brings({ data: { ...WAITING } });
    expect(refreshMock).not.toHaveBeenCalled();
    await goTo(DASHBOARD);
    expect(refreshMock.mock.calls).toEqual([ONCE]);
  });

  test('they waited, and went somewhere else: it is not theirs yet', async () => {
    open(PortalSuccess, { data: WAITING });
    await goTo('/library');
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test('it was theirs as they landed, and this was a second payment: none', async () => {
    open(PortalSuccess, {
      data: { ...WAITING, duplicate: { kind: 'purchase' } },
    });
    await goTo(DASHBOARD);
    expect(refreshMock).not.toHaveBeenCalled();
  });
});

describe('a piece', () => {
  const read = (state: string) => ({
    sessionStatus: 'complete',
    state,
    content: { id: 'c1', title: 'Earth Dragon', contentType: 'video' },
  });
  const PAGE = {
    unlock: null,
    contentUrl: '/content/earth-dragon',
    browseUrl: '/explore',
    libraryUrl: '/library',
    paymentHistoryUrl: '/account/payment',
    titleSuffix: 'MARROW',
  };

  test('landed before our record, and then theirs: once, however often it is read after', async () => {
    open(CheckoutSuccess, { ...PAGE, verification: read('recording') });
    expect(refreshMock).not.toHaveBeenCalled();
    await brings({ verification: read('unlocked') });
    // The page's data is read again for some other reason, fails, and is there again.
    await brings({ verification: null, verifyFailed: true });
    await brings({ verification: read('unlocked'), verifyFailed: false });
    expect(refreshMock.mock.calls).toEqual([ONCE]);
  });

  test('landed after it: none', async () => {
    open(CheckoutSuccess, { ...PAGE, verification: read('unlocked') });
    await brings({ verification: read('unlocked') });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test('refunded while they were there: it is not theirs, and nothing is read', async () => {
    open(CheckoutSuccess, { ...PAGE, verification: read('recording') });
    await brings({ verification: read('refunded') });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test('at the creators’ address there is no space, and nothing kept to read again', async () => {
    at.page.data = {};
    open(CheckoutSuccess, { ...PAGE, verification: read('recording') });
    await brings({ verification: read('unlocked') });
    expect(refreshMock).not.toHaveBeenCalled();
  });
});

describe('a membership', () => {
  const SUB = {
    id: 's1',
    organizationId: 'org-1',
    tierId: 't1',
    tierName: 'Soul Path',
    organizationName: 'MARROW',
    organizationSlug: 'space',
    startedAt: '2026-10-22T10:00:00.000Z',
  };
  const page = (subscription?: object) => ({
    data: {
      verification: {
        sessionStatus: 'complete',
        ...(subscription ? { subscription } : {}),
      },
      verifyFailed: false,
      org: { ...ORG, name: 'MARROW' },
    },
  });

  test('landed before our record, and then theirs: once', async () => {
    open(SubscriptionSuccess, page());
    await brings(page(SUB));
    await brings(page(SUB));
    expect(refreshMock.mock.calls).toEqual([ONCE]);
  });

  test('landed after it: none', async () => {
    open(SubscriptionSuccess, page(SUB));
    await brings(page(SUB));
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test('a second one, being given back, changes nothing they hold: none', async () => {
    open(SubscriptionSuccess, page());
    await brings(
      page({
        ...SUB,
        duplicateOf: { id: 's0', tierId: 't0', tierName: 'Deep Path' },
      })
    );
    expect(refreshMock).not.toHaveBeenCalled();
  });
});
