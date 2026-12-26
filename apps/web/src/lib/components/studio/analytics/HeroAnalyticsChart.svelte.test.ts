/**
 * Which tab the analytics chart is on. New dates put the chart away while they
 * are read and draw it again, and a series whose read failed has no tab, so
 * the tab somebody chose can be gone when the chart comes back.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import HeroAnalyticsChart from './HeroAnalyticsChart.svelte';

const days = ['2026-12-01', '2026-12-02', '2026-12-03'];
const figures = {
  revenue: {
    totalRevenueCents: 600,
    revenueByDay: days.map((date) => ({
      date,
      revenueCents: 200,
      purchaseCount: 1,
    })),
  },
  subscribers: {
    subscribersByDay: days.map((date) => ({ date, newSubscribers: 2 })),
  },
  followers: {
    followersByDay: days.map((date) => ({ date, newFollowers: 3 })),
  },
};

let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

type Told = { loading: boolean; unavailable: string[]; initialTab?: string };

function show(first: Partial<Told> = {}) {
  const told = $state<Told>({ loading: false, unavailable: [], ...first });
  app = mount(HeroAnalyticsChart, {
    target: document.body,
    props: {
      ...figures,
      hasCompareWindow: false,
      get loading() {
        return told.loading;
      },
      get unavailable() {
        return told.unavailable;
      },
      get initialTab() {
        return told.initialTab;
      },
    } as never,
  });
  flushSync();
  return {
    /** New dates: put away while they are read, then drawn with what came back. */
    readAgain(unavailable: string[] = []) {
      told.loading = true;
      flushSync();
      told.unavailable = unavailable;
      told.loading = false;
      flushSync();
    },
    fail(...unavailable: string[]) {
      told.unavailable = unavailable;
      flushSync();
    },
  };
}

const press = (name: string) => {
  const tab = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  ].find((el) => el.textContent?.trim() === name);
  if (!tab) throw new Error(`no tab: ${name}`);
  tab.click();
  flushSync();
};
const open = () =>
  document
    .querySelector('[role="tab"][aria-selected="true"]')
    ?.textContent?.trim();
/** The chart in the panel that shows, not one drawn in a hidden panel. */
const drawn = () =>
  !!document.querySelector('[role="tabpanel"]:not([hidden]) svg');

describe('HeroAnalyticsChart, its tab', () => {
  it('opens on the tab it is given, which need not be the first', () => {
    show({ initialTab: 'followers' });
    expect(open()).toBe('Followers');
    expect(drawn()).toBe(true);
  });

  it('opens on the first there is when that one’s read failed', () => {
    show({ unavailable: ['revenue'] });
    expect(open()).toBe('Subscribers');
    expect(drawn()).toBe(true);
  });

  it('follows a press there and back', () => {
    show();
    press('Followers');
    expect(open()).toBe('Followers');
    expect(drawn()).toBe(true);
    press('Revenue');
    expect(open()).toBe('Revenue');
    expect(drawn()).toBe(true);
  });

  it('keeps the chosen tab when new dates are read', () => {
    const chart = show();
    press('Followers');
    chart.readAgain();
    expect(open()).toBe('Followers');
    expect(drawn()).toBe(true);
  });

  it('never shows an empty chart when the chosen tab’s read failed, and goes back once it is read', () => {
    const chart = show();
    press('Followers');
    chart.readAgain(['followers']);
    expect(open()).toBe('Revenue');
    expect(drawn()).toBe(true);

    chart.readAgain();
    expect(open()).toBe('Followers');
    expect(drawn()).toBe(true);
  });

  it('the same when it fails with the chart still up', () => {
    const chart = show();
    press('Followers');
    chart.fail('followers');
    expect(open()).toBe('Revenue');
    expect(drawn()).toBe(true);
  });
});
