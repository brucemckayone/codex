/**
 * The studio's menu and its quick search lead only where a person may go.
 *
 * A creator had Analytics in the menu, and Analytics, Team, Customers, Settings
 * and Billing in the quick search: each sent them back to the dashboard. In the
 * personal studio Analytics led to a page that doesn't exist.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);

import CommandPalette from '$lib/components/command-palette/CommandPalette.svelte';
import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import StudioSidebar from '../StudioSidebar.svelte';

const ROUTES = join(process.cwd(), 'src/routes');
const SPACE = join(ROUTES, '_org/[slug]/studio');
const PERSONAL = join(ROUTES, '_creators/studio');
type Role = 'creator' | 'admin' | 'owner';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const links = () => [
  ...new Set(
    [...document.querySelectorAll('nav a[href^="/studio"]')].map((a) =>
      a.getAttribute('href')
    )
  ),
];
function menu(role: Role, context: 'org' | 'personal' = 'org') {
  setPage('/studio');
  component = mount(StudioSidebar, {
    target: document.body,
    props: {
      role,
      context,
      user: { name: 'Ellen', email: 'ellen@example.test' },
      badgeCounts: { draftContent: 0 },
      brand: { name: 'Hollow Oak' },
      switcher: {
        currentContext: context,
        currentSlug: 'hollow-oak',
        orgs: [],
      },
      mode: 'mobile',
    } as never,
  });
  flushSync();
  return links();
}

/** The roles a page of the studio sends back, read from its own guard. */
function sentBack(href: string): Role[] {
  const folder = join(SPACE, href.replace('/studio', ''));
  const said = ['+page.svelte', '+page.server.ts']
    .map((name) => join(folder, name))
    .filter((file) => existsSync(file))
    .map((file) => readFileSync(file, 'utf8'))
    .filter((source) =>
      /goto\('\/studio'\)|redirect\(\d+, '\/studio'\)/.test(source)
    )
    .join('\n');
  const kept = [...said.matchAll(/[uU]serRole !== '(\w+)'/g)].map((m) => m[1]);
  if (kept.length === 0) return [];
  return (['creator', 'admin', 'owner'] as const).filter(
    (role) => !kept.includes(role)
  );
}

describe('the menu', () => {
  test.each([
    'creator',
    'admin',
    'owner',
  ] as const)('of the %s holds no page that sends them back', (role) => {
    const shown = menu(role);
    expect(shown.length).toBeGreaterThan(2);
    expect(shown.filter((href) => sentBack(href ?? '').includes(role))).toEqual(
      []
    );
  });

  test('of an admin has the plans and the payouts, and none of Sales, Subscribers and Billing', () => {
    const shown = menu('admin');
    expect(shown).toEqual(
      expect.arrayContaining(['/studio/monetisation', '/studio/payouts'])
    );
    for (const closed of [
      '/studio/subscribers',
      '/studio/sales',
      '/studio/billing',
    ])
      expect(shown).not.toContain(closed);
  });

  test('of the personal studio holds only pages that are there', () => {
    const shown = menu('owner', 'personal');
    expect(shown.length).toBeGreaterThan(3);
    expect(
      shown.filter(
        (href) =>
          !existsSync(
            join(PERSONAL, (href ?? '').replace('/studio', ''), '+page.svelte')
          )
      )
    ).toEqual([]);
  });

  test('is read from guards that are really there', () => {
    // Without this a guard written another way would make the first test blind.
    expect(sentBack('/studio/team')).toEqual(['creator']);
    expect(sentBack('/studio/billing')).toEqual(['creator', 'admin']);
    expect(sentBack('/studio/content')).toEqual([]);
    expect(readdirSync(SPACE)).toContain('analytics');
  });
});

describe('the quick search', () => {
  function palette(props: Record<string, unknown>) {
    component = mount(CommandPalette, {
      target: document.body,
      props: props as never,
    });
    flushSync();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })
    );
    flushSync();
    return [...document.querySelectorAll('[role="option"]')].map(
      (row) => row.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    );
  }

  test('of a creator offers what a creator may open', () => {
    const rows = palette({ role: 'creator', context: 'org' });
    expect(rows).toEqual(expect.arrayContaining(['Content', 'Media']));
    for (const closed of [
      'Analytics',
      'Team',
      'Customers',
      'Settings',
      'Billing',
    ])
      expect(rows).not.toContain(closed);
  });

  test('of an owner offers all of it', () => {
    expect(palette({ role: 'owner', context: 'org' })).toEqual(
      expect.arrayContaining(['Analytics', 'Team', 'Customers', 'Billing'])
    );
  });

  test('of the personal studio offers no page of a space', () => {
    const rows = palette({ role: 'owner', context: 'personal' });
    expect(rows).toEqual(expect.arrayContaining(['Content', 'Settings']));
    for (const elsewhere of ['Analytics', 'Team', 'Customers', 'Billing'])
      expect(rows).not.toContain(elsewhere);
  });
});
