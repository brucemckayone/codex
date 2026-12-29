import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type BrowserContext, expect, type Page } from '@playwright/test';
import { type BudgetsFile, budgetOf } from '../../src/lib/perf/budgets';
import { pageDataBytes } from '../../src/lib/perf/page-data';
import { test } from '../fixtures/auth';
import { aliasSessionCookies } from '../helpers/auth-cookies';
import { orgUrl } from '../helpers/origin';
import { loginAsSeedViewer, SEED_VIEWER } from '../helpers/seed-auth';
import { workerUrl } from '../helpers/workers';

/**
 * Organization Member E2E Tests
 *
 * Demonstrates usage of org member fixtures for testing role-based
 * access control in organization-scoped features.
 *
 * These tests create users with specific organization roles using
 * the createOrgMember and createOrgWithMembers fixtures.
 *
 * Valid roles (from database schema):
 * - 'owner' - Organization creator, full control
 * - 'admin' - Administrative access, can manage members
 * - 'creator' - Can publish content to the organization
 * - 'member' - Basic member access
 * - 'subscriber' - Paid subscriber access to org content
 */

test.describe
  .serial('Organization Member - Fixtures', () => {
    test('org member can be created with specific role', async ({
      createOrgMember,
    }) => {
      // Use timestamp to ensure unique email
      const timestamp = Date.now();
      const admin = await createOrgMember({
        email: `admin-org-${timestamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'admin',
        orgName: `Test Organization ${timestamp}`,
        orgSlug: `test-org-${timestamp}`,
      });

      // Verify the context has all expected properties
      expect(admin.user).toBeDefined();
      expect(admin.user.email).toContain(`admin-org-${timestamp}`);
      expect(admin.organization).toBeDefined();
      expect(admin.organization.slug).toContain(`test-org-${timestamp}`);
      expect(admin.orgRole).toBe('admin');
      // BetterAuth uses better-auth.session_token format
      expect(admin.cookie).toContain('better-auth.session_token');
    });

    test('can create multiple members with different roles in same org', async ({
      createOrgWithMembers,
      getMemberByRole,
    }) => {
      test.slow(); // Creates 4 members via HTTP, takes longer
      const timestamp = Date.now();
      const { memberContexts } = await createOrgWithMembers(
        {
          name: `Multi-Role Org ${timestamp}`,
          slug: `multi-role-org-${timestamp}`,
        },
        [
          {
            email: `owner-${timestamp}@test.com`,
            password: 'Test123!',
            role: 'owner',
          },
          {
            email: `admin-${timestamp}@test.com`,
            password: 'Test123!',
            role: 'admin',
          },
          {
            email: `creator-${timestamp}@test.com`,
            password: 'Test123!',
            role: 'creator',
          },
          {
            email: `member-${timestamp}@test.com`,
            password: 'Test123!',
            role: 'member',
          },
        ]
      );

      // Verify all members were created
      expect(memberContexts).toHaveLength(4);

      // Verify we can find members by role
      const owner = getMemberByRole(memberContexts, 'owner');
      const admin = getMemberByRole(memberContexts, 'admin');
      const creator = getMemberByRole(memberContexts, 'creator');
      const member = getMemberByRole(memberContexts, 'member');

      expect(owner?.orgRole).toBe('owner');
      expect(admin?.orgRole).toBe('admin');
      expect(creator?.orgRole).toBe('creator');
      expect(member?.orgRole).toBe('member');

      // All members share the same organization
      expect(owner?.organization.id).toBe(admin?.organization.id);
      expect(owner?.organization.id).toBe(creator?.organization.id);
      expect(owner?.organization.id).toBe(member?.organization.id);
    });

    test('can add member to existing organization', async ({
      createOrgMember,
    }) => {
      const timestamp = Date.now();
      // Create first org and owner
      const orgOwner = await createOrgMember({
        email: `org-owner-${timestamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'owner',
        orgName: `Existing Org ${timestamp}`,
        orgSlug: `existing-org-${timestamp}`,
      });

      // Add a new member to the same organization
      const newMember = await createOrgMember({
        email: `new-member-${timestamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        organization: orgOwner.organization, // Use existing org
      });

      // Verify both users are in the same org
      expect(newMember.organization.id).toBe(orgOwner.organization.id);
      expect(newMember.organization.slug).toContain(
        `existing-org-${timestamp}`
      );
      expect(newMember.orgRole).toBe('member');
    });

    test('subscriber role is supported', async ({ createOrgMember }) => {
      const timestamp = Date.now();
      const subscriber = await createOrgMember({
        email: `subscriber-${timestamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'subscriber',
        orgName: `Content Org ${timestamp}`,
        orgSlug: `content-org-${timestamp}`,
      });

      expect(subscriber.orgRole).toBe('subscriber');
      expect(subscriber.user.email).toContain(`subscriber-${timestamp}`);
    });
  });

test.describe
  .serial('Organization Page - With Authenticated Member', () => {
    test('authenticated org member can access organization page', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const timestamp = Date.now();
      const orgName = `Access Test Org ${timestamp}`;
      // Create org member
      const member = await createOrgMember({
        email: `member-access-${timestamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName,
        orgSlug: `access-test-org-${timestamp}`,
      });
      await signIn(page.context(), member.cookie);

      // A space lives at its own address: a path on the platform's is no page.
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));

      // Inside, and in the space's own name.
      await expect(page).toHaveTitle(`For you · ${orgName}`);
    });

    test('can use createOrgWithMembers for complex scenarios', async ({
      createOrgWithMembers,
    }) => {
      test.slow(); // Creates 3 members via HTTP, takes longer
      const timestamp = Date.now();
      // Create a content team with different roles
      const { organization, memberContexts } = await createOrgWithMembers(
        {
          name: `Content Team ${timestamp}`,
          slug: `content-team-${timestamp}`,
        },
        [
          {
            email: `lead-${timestamp}@test.com`,
            password: 'Test123!',
            role: 'owner',
          },
          {
            email: `editor-${timestamp}@test.com`,
            password: 'Test123!',
            role: 'admin',
          },
          {
            email: `writer-${timestamp}@test.com`,
            password: 'Test123!',
            role: 'creator',
          },
        ]
      );

      // Verify setup
      expect(memberContexts).toHaveLength(3);
      expect(organization.slug).toContain(`content-team-${timestamp}`);

      // First member should be owner
      expect(memberContexts[0].orgRole).toBe('owner');
    });
  });

/**
 * The app's frame for people inside (Org Home epic 4, Codex-4mxee.4). A member
 * is inside; a visitor (signed out) gets the Front at `/` (epic 12) and
 * keeps today's shell on every other page. Each case waits for the frame's client-only `data-ready` mark
 * before pressing anything: visible is not hydrated.
 */
async function signIn(context: BrowserContext, cookie: string) {
  const pairs = cookie
    .split('; ')
    .map((part) => {
      const at = part.indexOf('=');
      return { name: part.slice(0, at), value: part.slice(at + 1) };
    })
    .filter((c) => c.name && c.value);
  await context.addCookies(aliasSessionCookies(pairs));
}

const insideSidebar = (page: Page) =>
  page.locator('nav.sidebar-rail[data-inside][data-ready]');

/** The frame answers a press, at any width: the action bar's or the dock's client-only mark. */
const answers = (page: Page) =>
  expect(
    page
      .locator('.action-bar[data-ready], .dock[data-ready]')
      .filter({ visible: true })
      .first()
  ).toBeVisible();

test.describe
  .serial('The frame: the desktop sidebar (Codex-4mxee.4.2)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('a member gets the sidebar: For you, Browse, Portals, Your library, and Search everything', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-member-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Frame Org ${stamp}`,
        orgSlug: `frame-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(
        orgUrl(baseURL ?? '', member.organization.slug, '/explore')
      );

      const nav = insideSidebar(page);
      await expect(nav).toBeVisible();
      for (const place of ['For you', 'Browse', 'Portals', 'Your library']) {
        await expect(nav.getByRole('link', { name: place })).toBeVisible();
      }
      await expect(nav.getByRole('link', { name: 'Browse' })).toHaveAttribute(
        'aria-current',
        'page'
      );
      await expect(
        nav.getByRole('button', { name: 'Search everything' })
      ).toBeVisible();
      // Open at 1440 (240px), and the page column beside it.
      const width = await nav.evaluate((el) =>
        Math.round(el.getBoundingClientRect().width)
      );
      expect(width).toBeGreaterThanOrEqual(230);
      await expect(nav.getByRole('heading', { name: 'History' })).toBeVisible();
    });

    test('the sidebar folds to icons and remembers it across a reload', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-fold-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Fold Org ${stamp}`,
        orgSlug: `fold-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));

      const nav = insideSidebar(page);
      await expect(nav).toBeVisible();
      await page.mouse.move(1300, 450); // a pointer resting elsewhere
      await nav.getByRole('button', { name: 'Fold the sidebar' }).click();
      const railWidth = () =>
        nav.evaluate((el) => Math.round(el.getBoundingClientRect().width));
      await expect.poll(railWidth, { timeout: 3000 }).toBe(64);

      await page.reload();
      await expect(insideSidebar(page)).toBeVisible();
      // The first HTML already has it folded: the server read its cookie.
      expect(await railWidth()).toBe(64);
    });

    test('folded from 1024 to 1280, it opens over the page under a resting pointer', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      await page.setViewportSize({ width: 1024, height: 800 });
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-peek-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Peek Org ${stamp}`,
        orgSlug: `peek-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));

      const nav = insideSidebar(page);
      await expect(nav).toBeVisible();
      const railWidth = () =>
        nav.evaluate((el) => Math.round(el.getBoundingClientRect().width));
      await page.mouse.move(900, 400);
      expect(await railWidth()).toBe(64);
      await page.mouse.move(32, 400);
      await expect
        .poll(railWidth, { timeout: 3000 })
        .toBeGreaterThanOrEqual(230);
      // Open over the page: the page column did not move.
      const mainLeft = await page
        .locator('#main-content')
        .evaluate((el) => Math.round(el.getBoundingClientRect().left));
      expect(mainLeft).toBe(64);
    });

    test("a visitor keeps today's rail on the org's other pages", async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const owner = await createOrgMember({
        email: `frame-owner-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'owner',
        orgName: `Visitor Org ${stamp}`,
        orgSlug: `visitor-org-${stamp}`,
      });
      // `/` is the Front for a visitor (Codex-4mxee.12.1): the frame is
      // every other page's.
      await page.goto(
        orgUrl(baseURL ?? '', owner.organization.slug, '/explore')
      );

      const rail = page.getByRole('navigation', {
        name: 'Organization navigation',
      });
      await expect(rail).toBeVisible();
      await expect(rail).not.toHaveAttribute('data-inside', '');
      await expect(rail.getByRole('link', { name: 'Explore' })).toBeVisible();
      await expect(
        rail.getByRole('link', { name: 'For you', exact: true })
      ).toHaveCount(0);
    });
  });

test.describe
  .serial('The frame: the desktop action bar (Codex-4mxee.4.3)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('a member’s bar holds Watch, Listen and Read and Search; the kind you are on is marked', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-bar-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Bar Org ${stamp}`,
        orgSlug: `bar-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(
        orgUrl(baseURL ?? '', member.organization.slug, '/explore')
      );

      const bar = page.locator('.action-bar[data-ready]');
      await expect(bar).toBeVisible();
      const kinds = bar.getByRole('navigation', {
        name: 'Watch, Listen or Read',
      });
      for (const kind of ['Watch', 'Listen', 'Read']) {
        await expect(kinds.getByRole('link', { name: kind })).toBeVisible();
      }
      await expect(
        bar.getByRole('button', { name: 'Search everything' })
      ).toBeVisible();

      // Codex-4mxee.6.1: a kind leads to its own view, which carries the
      // kinds too, the one you are in marked.
      await kinds.getByRole('link', { name: 'Listen' }).click();
      await expect(page).toHaveURL(/\/listen$/);
      await expect(kinds.getByRole('link', { name: 'Listen' })).toHaveAttribute(
        'aria-current',
        'page'
      );
      await kinds.getByRole('link', { name: 'Watch' }).click();
      await expect(page).toHaveURL(/\/watch$/);

      // Search beside the bar opens the search, named for the place
      // (Codex-4mxee.10.6; H kit/side.js `SCOPE`): on Watch, Search videos.
      await bar.getByRole('button', { name: 'Search videos' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
    });

    test('For you’s bar holds its halves, For me and From the org, not the kinds', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-halves-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Halves Org ${stamp}`,
        orgSlug: `halves-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));

      const bar = page.locator('.action-bar[data-ready]');
      const halves = bar.getByRole('navigation', { name: 'On this page' });
      await expect(
        halves.getByRole('button', { name: 'For me' })
      ).toHaveAttribute('aria-current', 'location');
      await expect(
        halves.getByRole('button', { name: `From Halves Org ${stamp}` })
      ).toBeVisible();
      await expect(
        bar.getByRole('navigation', { name: 'Watch, Listen or Read' })
      ).toHaveCount(0);
    });

    test('the bar sits at the foot of the main panel, beside the sidebar', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-foot-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Foot Org ${stamp}`,
        orgSlug: `foot-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));

      const bar = page.locator('.action-bar[data-ready]');
      await expect(bar).toBeVisible();
      const box = await bar.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { left: Math.round(r.left), bottom: Math.round(r.bottom) };
      });
      // Beside the open sidebar (240px at 1440), at the foot of the window.
      expect(box.left).toBeGreaterThanOrEqual(230);
      expect(900 - box.bottom).toBeLessThanOrEqual(32);
    });

    test('a visitor has no action bar on the org’s other pages', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const owner = await createOrgMember({
        email: `frame-nobar-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'owner',
        orgName: `No Bar Org ${stamp}`,
        orgSlug: `no-bar-org-${stamp}`,
      });
      // `/` is the Front for a visitor (Codex-4mxee.12.1): the frame is
      // every other page's.
      await page.goto(
        orgUrl(baseURL ?? '', owner.organization.slug, '/explore')
      );
      await expect(
        page.getByRole('navigation', { name: 'Organization navigation' })
      ).toBeVisible();
      await expect(page.locator('.action-bar')).toHaveCount(0);
    });
  });

test.describe
  .serial('The frame: the phone dock (Codex-4mxee.4.4)', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    const dock = (page: Page) => page.locator('.dock[data-inside][data-ready]');

    test('a member’s dock: For you, Browse, Portals, Your library and Search; no More', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-dock-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Dock Org ${stamp}`,
        orgSlug: `dock-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));

      const nav = dock(page).getByRole('navigation', {
        name: 'Mobile navigation',
      });
      await expect(nav).toBeVisible();
      for (const name of ['For you', 'Browse', 'Portals', 'Your library']) {
        await expect(nav.getByRole('link', { name })).toBeVisible();
      }
      await expect(nav.getByRole('button', { name: 'Search' })).toBeVisible();
      await expect(nav.getByRole('button', { name: 'More' })).toHaveCount(0);

      // Watch, Listen and Read ride in the slot where you browse, not on
      // For you (prototype H: For you's dock holds the places alone).
      const kinds = dock(page).getByRole('navigation', {
        name: 'Watch, Listen or Read',
      });
      await expect(kinds).toHaveCount(0);
      await page.goto(
        orgUrl(baseURL ?? '', member.organization.slug, '/explore')
      );
      await expect(kinds.getByRole('link', { name: 'Watch' })).toBeVisible();
    });

    test('the top avatar opens You, a page of its own (Codex-4mxee.10.5)', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-you-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `You Org ${stamp}`,
        orgSlug: `you-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));
      await expect(dock(page)).toBeVisible();

      await page.getByRole('link', { name: 'You', exact: true }).tap();
      await expect(page).toHaveURL(/\/you$/);
      await expect(page.getByRole('dialog', { name: 'You' })).toHaveCount(0);
      await expect(
        page.getByRole('heading', { level: 2, name: /^Your place at / })
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { level: 2, name: 'Settings' })
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Sign out' })
      ).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'You', exact: true })
      ).toHaveAttribute('aria-current', 'page');
    });

    // The browser keeps its own copy of a page and asks nobody on the way Back
    // (Codex-8edn4): it is looked at in the head, before it is painted.
    test('signed out, Back brings nobody their page again', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `back-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Back Org ${stamp}`,
        orgSlug: `back-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      const you = orgUrl(baseURL ?? '', member.organization.slug, '/you');
      const signOut = page.getByRole('button', { name: 'Sign out' });
      const howItCame = () =>
        page.evaluate(
          () =>
            (
              performance.getEntriesByType(
                'navigation'
              )[0] as PerformanceNavigationTiming
            ).type
        );
      await page.goto(you);
      await expect(signOut).toBeVisible();

      // While they are here Back is the browser's own, and asks for nothing.
      await page.goto('/about');
      await page.evaluate(() => history.back());
      await expect(page).toHaveURL(you);
      await expect(signOut).toBeVisible();
      expect(await howItCame()).toBe('back_forward');

      // Seen is not awake: before its script is, a press here does nothing.
      await answers(page);
      await signOut.tap();
      // Signing out stays in the space, at its own sign-in and under its name.
      await expect(page).toHaveURL(
        orgUrl(baseURL ?? '', member.organization.slug, '/login?logout=1')
      );
      await expect(page.getByTestId('login-form')).toBeVisible();
      await expect(page).toHaveTitle(new RegExp(`Back Org ${stamp}`));
      const names = (await page.context().cookies()).map(({ name }) => name);
      expect(names).not.toContain('codex-session');
      expect(names).not.toContain('codex-who');

      // Away from the sign-in it was on, and not to their page.
      await page.evaluate(() => history.back());
      await expect(page).not.toHaveURL(/\/you|logout/);
      await expect(page.locator('html')).toBeVisible();
      await expect(signOut).toHaveCount(0);
      expect(await page.content()).not.toContain(`back-${stamp}@test.com`);
    });

    test('it shrinks as you scroll down', async ({ page, baseURL }) => {
      // An org with pieces: an empty one has no page to scroll, and the dock
      // stays open near the top.
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'of-blood-and-bones', '/watch'));
      await expect(dock(page)).toBeVisible();
      await expect(
        page.locator('main a[href*="/content/"]').first()
      ).toBeVisible();

      await page.mouse.wheel(0, 600);
      await expect(
        page.locator('.dock[data-inside][data-compact]')
      ).toBeVisible();
    });

    // The frame switches at 1024 for someone inside (the owner, 2026-12-13;
    // prototype H's 64rem), not at the app's 768.
    test('a member at 900px gets the dock and You, not the sidebar or the bar', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      await page.setViewportSize({ width: 900, height: 800 });
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-tablet-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Tablet Org ${stamp}`,
        orgSlug: `tablet-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(
        orgUrl(baseURL ?? '', member.organization.slug, '/explore')
      );

      const nav = dock(page).getByRole('navigation', {
        name: 'Mobile navigation',
      });
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Browse' })).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'You', exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole('navigation', { name: 'Organization navigation' })
      ).toBeHidden();
      await expect(page.locator('.action-bar')).toBeHidden();
      // The page column takes the whole width: no sidebar beside it.
      const mainLeft = await page
        .locator('#main-content')
        .evaluate((el) => Math.round(el.getBoundingClientRect().left));
      expect(mainLeft).toBe(0);
    });

    test('a visitor at 900px keeps today’s rail on the other pages, and no dock', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      await page.setViewportSize({ width: 900, height: 800 });
      const stamp = Date.now();
      const owner = await createOrgMember({
        email: `frame-tablet-visitor-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'owner',
        orgName: `Tablet Visitor Org ${stamp}`,
        orgSlug: `tablet-visitor-org-${stamp}`,
      });
      // `/` is the Front for a visitor (Codex-4mxee.12.1): the frame is
      // every other page's.
      await page.goto(
        orgUrl(baseURL ?? '', owner.organization.slug, '/explore')
      );
      await expect(
        page.getByRole('navigation', { name: 'Organization navigation' })
      ).toBeVisible();
      await expect(
        page.getByRole('navigation', { name: 'Mobile navigation' })
      ).toBeHidden();
    });

    test('a visitor keeps today’s dock on the other pages, More and all', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const owner = await createOrgMember({
        email: `frame-visitor-dock-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'owner',
        orgName: `Visitor Dock Org ${stamp}`,
        orgSlug: `visitor-dock-org-${stamp}`,
      });
      // `/` is the Front for a visitor (Codex-4mxee.12.1): the frame is
      // every other page's.
      await page.goto(
        orgUrl(baseURL ?? '', owner.organization.slug, '/explore')
      );
      const nav = page.getByRole('navigation', { name: 'Mobile navigation' });
      await expect(nav.getByRole('button', { name: 'More' })).toBeVisible();
      await expect(page.locator('.dock[data-inside]')).toHaveCount(0);
    });
  });

test.describe
  .serial('The frame: Back steps through what you opened (Codex-4mxee.4.5)', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    async function memberOn(
      page: Page,
      baseURL: string | undefined,
      createOrgMember: (o: {
        email: string;
        password: string;
        orgRole: 'member';
        orgName: string;
        orgSlug: string;
      }) => Promise<{ cookie: string; organization: { slug: string } }>,
      name: string
    ) {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `frame-${name}-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Back ${name} ${stamp}`,
        orgSlug: `back-${name}-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      // Two pages, so Back has somewhere to leave to.
      await page.goto(
        orgUrl(baseURL ?? '', member.organization.slug, '/explore')
      );
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));
      await expect(
        page.locator('.dock[data-inside][data-ready]')
      ).toBeVisible();
    }

    // You is a page of its own now (Codex-4mxee.10.5): an ordinary step.
    test('Back from You returns to the page it was opened from', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      await memberOn(page, baseURL, createOrgMember, 'you');
      await page.getByRole('link', { name: 'You', exact: true }).tap();
      await expect(page).toHaveURL(/\/you$/);

      await page.goBack();
      await expect(page).toHaveURL(/\/$/);

      await page.goBack();
      await expect(page).toHaveURL(/\/explore$/);
    });

    test('Back closes the search before it leaves the page', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      await memberOn(page, baseURL, createOrgMember, 'search');
      await page
        .getByRole('navigation', { name: 'Mobile navigation' })
        .getByRole('button', { name: 'Search' })
        .tap();
      await expect(page.getByRole('dialog')).toBeVisible();

      await page.goBack();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(/\/$/);
    });

    // The search is still a step of the frame (You became a page, 10.5).
    test('closing the search itself spends its step: one Back then leaves', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      await memberOn(page, baseURL, createOrgMember, 'close');
      await page
        .getByRole('navigation', { name: 'Mobile navigation' })
        .getByRole('button', { name: 'Search' })
        .tap();
      const search = page.getByRole('dialog');
      await expect(search).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(search).toHaveCount(0);

      await page.goBack();
      await expect(page).toHaveURL(/\/explore$/);
    });
  });

/**
 * For you (Org Home epic 5, Codex-4mxee.5). The org's address picks its page
 * from who you are (decision 3): someone inside lands on For you; anyone else
 * keeps today's landing until the Front (epic 12).
 */
test.describe
  .serial('For you at the org’s address (Codex-4mxee.5.1)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('a member lands on For you: theirs first, then the org’s', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const orgName = `For You Org ${stamp}`;
      const member = await createOrgMember({
        email: `foryou-member-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName,
        orgSlug: `for-you-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));

      const welcome = page.getByRole('heading', {
        level: 1,
        name: /^Welcome back/,
      });
      const org = page.getByRole('heading', {
        level: 2,
        name: `From ${orgName}`,
      });
      await expect(welcome).toBeVisible();
      await expect(org).toBeVisible();
      await expect(page).toHaveTitle(`For you · ${orgName}`);
      // The welcome comes before the org's half, in the page's own order.
      const [welcomeTop, orgTop] = await Promise.all(
        [welcome, org].map((l) =>
          l.evaluate((el) => el.getBoundingClientRect().top)
        )
      );
      expect(welcomeTop).toBeLessThan(orgTop);
      // Not the landing: no hero.
      await expect(page.locator('[data-hero-root]')).toHaveCount(0);
      // The sidebar's For you is the page you are on.
      await expect(
        insideSidebar(page).getByRole('link', { name: 'For you', exact: true })
      ).toHaveAttribute('aria-current', 'page');
    });

    test('a visitor gets the Front, and no For you', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const owner = await createOrgMember({
        email: `foryou-owner-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'owner',
        orgName: `Visitor Home ${stamp}`,
        orgSlug: `visitor-home-${stamp}`,
      });
      await page.goto(orgUrl(baseURL ?? '', owner.organization.slug, '/'));

      await expect(page.locator('.fr [data-block="top"]')).toBeVisible();
      await expect(
        page.getByRole('heading', { level: 1, name: /^Welcome back/ })
      ).toHaveCount(0);
    });
  });

/**
 * For you, the person's own half (Codex-4mxee.5.2): the welcome, Continue,
 * Your portal and New since. The seeded viewer (an active Standard
 * membership on studio-alpha, two pieces under way there) for the welcome
 * and Continue; a fresh org for the parts that leave when they are empty.
 * Nothing here writes the seed's rows: the refusal case fails the requests.
 */
test.describe
  .serial('For you: yours first (Codex-4mxee.5.2)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('the welcome says where a member stands, over the org’s shader', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/'));

      const welcome = page.locator('header.fy-wel');
      await expect(
        welcome.getByRole('heading', { level: 1, name: /^Welcome back/ })
      ).toBeVisible();
      await expect(welcome).toContainText(/Standard member/);
      // One shader on the page: the welcome is a window onto the layout's.
      await expect(page.locator('canvas.shader-window')).toHaveCount(1);
    });

    test('Continue: one slider, its count in its heading, each card its own menu', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/'));

      const continueHeading = page.getByRole('heading', {
        level: 2,
        name: /^Continue \d+ in progress$/,
      });
      await expect(continueHeading).toBeVisible();

      // One button, named for what it does next: More for…, then Close….
      const dots = page.getByRole('button', {
        name: /^(More for|Close the menu for) Intro to TypeScript$/,
      });
      await dots.click();
      await expect(dots).toHaveAttribute('aria-expanded', 'true');
      await expect(dots).toHaveAccessibleName(/^Close the menu for /);
      const menu = page.getByRole('group', { name: 'Intro to TypeScript' });
      for (const action of ['Remove from Continue', 'Mark as finished']) {
        await expect(menu.getByRole('button', { name: action })).toBeVisible();
      }
      await expect(menu.getByRole('link', { name: 'Details' })).toBeFocused();

      await page.keyboard.press('Escape');
      await expect(dots).toHaveAttribute('aria-expanded', 'false');
      await expect(
        page.getByRole('button', { name: 'More for Intro to TypeScript' })
      ).toBeFocused();
    });

    test('a refused Remove from Continue brings the card back, and says so', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/'));
      const card = page.getByRole('button', {
        name: 'More for Intro to TypeScript',
      });
      await expect(card).toBeVisible();

      // The removal's commands fail; the seed's own row is never written.
      await page.route('**/_app/remote/**', (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({ status: 500, body: '{}' })
          : route.continue()
      );
      await card.click();
      await page
        .getByRole('group', { name: 'Intro to TypeScript' })
        .getByRole('button', { name: 'Remove from Continue' })
        .click();

      await expect(
        page.getByText('Couldn’t remove it from Continue. Try again.')
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'More for Intro to TypeScript' })
      ).toBeVisible();
      await page.unroute('**/_app/remote/**');
    });

    test('with nothing new, New since is not there', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `foryou-new-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Quiet Org ${stamp}`,
        orgSlug: `quiet-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(orgUrl(baseURL ?? '', member.organization.slug, '/'));

      await expect(
        page.getByRole('heading', { level: 1, name: /^Welcome back/ })
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { level: 2, name: /^New (since|this week)/ })
      ).toHaveCount(0);
      // Nothing under way and nothing free to start: no Continue, no Start here.
      await expect(
        page.getByRole('heading', { level: 2, name: /^(Continue|Start here)/ })
      ).toHaveCount(0);
    });
  });

test.describe
  .serial('For you: the org’s half (Codex-4mxee.5.3)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    /** The org half's parts, in the page's order. */
    const orgParts = (page: Page) =>
      page
        .locator('[data-half="org"] [data-part]')
        .evaluateAll((parts) =>
          parts.map((part) => part.getAttribute('data-part'))
        );

    test('the org’s half, in its order: Picked, topics, the library, portals to start', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.context().clearCookies({ name: 'codex-fy-picked' });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/'));

      await expect(
        page.getByRole('heading', {
          level: 2,
          name: /^(Picked by|The newest from) Studio Alpha$/,
        })
      ).toBeVisible();
      // Let every streamed part arrive before reading the order.
      await expect(page.locator('[data-half="org"] .fy-skel')).toHaveCount(0);
      const order = ['picked', 'topics', 'library', 'start-portals'];
      const parts = await orgParts(page);
      expect(parts[0]).toBe('picked');
      expect(parts).toEqual(order.filter((part) => parts.includes(part)));
    });

    test('Picked steps back to the foot once its picks are the same as on an earlier day', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.context().clearCookies({ name: 'codex-fy-picked' });
      const home = orgUrl(baseURL ?? '', 'studio-alpha', '/');
      await page.goto(home);
      await expect(page.locator('[data-part="picked"]')).toBeVisible();

      // First sight remembers today's picks; make that an earlier day. The
      // browser writes the memory once For you is drawn there (part 10.10).
      const memoryOf = async () =>
        (await page.context().cookies(home)).find(
          (cookie) => cookie.name === 'codex-fy-picked'
        );
      await expect
        .poll(async () => (await memoryOf())?.value ?? '')
        .toMatch(/^\d{4}-\d{2}-\d{2}\.[0-9a-z]+$/);
      const memory = await memoryOf();
      if (!memory) throw new Error('the picks memory went away');
      await page
        .context()
        .addCookies([
          { ...memory, value: memory.value.replace(/^[^.]+/, '2000-01-01') },
        ]);

      await page.reload();
      await expect(page.locator('[data-half="org"] .fy-skel')).toHaveCount(0);
      const parts = await orgParts(page);
      expect(parts.at(-1)).toBe('picked');
      expect(parts.filter((part) => part === 'picked')).toHaveLength(1);
    });
  });

test.describe
  .serial('For you: what it takes, and the agreed names (Codex-4mxee.5.4)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('Continue keeps watching: the agreed words on a card under way', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/'));
      const card = page
        .locator('[data-part="continue"] .cc, [data-part="continue"] .sc')
        .filter({ hasText: 'Intro to TypeScript' });
      await expect(card).toContainText(/Keep watching/);
      await expect(card).not.toContainText(/\bResume\b/);
    });

    test('every card in the org’s half says Members, its price, Bought, Included, or nothing', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/'));
      await expect(page.locator('[data-half="org"] .fy-skel')).toHaveCount(0);

      const words = await page
        .locator(
          '[data-half="org"] .fy-pick__takes, [data-half="org"] .cc__takes, [data-half="org"] .price-badge__label'
        )
        .allInnerTexts();
      for (const said of words.map((w) => w.trim()).filter(Boolean)) {
        // A portal the person's plan includes says so (prototype H), never a price.
        expect(said).toMatch(
          /^(Members|Followers|Bought|Included with membership|A single purchase|A guided path|£\d+\.\d{2})$/
        );
      }
      // No kind is called Audio anywhere on the page.
      await expect(page.getByText(/^Audio$/)).toHaveCount(0);
    });
  });

test.describe
  .serial('Watch, Listen and Read (Codex-4mxee.6.1)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    /** The number at the start of a count's words ("12 of 30 videos": 12). */
    const lead = (text: string | null) =>
      Number((text ?? '').match(/\d+/)?.[0] ?? Number.NaN);

    test('a visitor who opens a kind view goes to Explore with the same kind', async ({
      page,
      baseURL,
    }) => {
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/listen'));
      await expect(page).toHaveURL(/\/explore\?type=audio$/);
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/browse'));
      await expect(page).toHaveURL(/\/explore$/);
    });

    test('Browse opens a kind view for someone inside, the kind marked in the bar', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/browse'));
      await expect(page).toHaveURL(/\/(watch|listen|read)$/);
      const view = page.locator('[data-kind-view][data-ready]');
      await expect(view).toBeVisible();
      const kind = await view.getAttribute('data-kind-view');
      const word = { watch: 'Watch', listen: 'Listen', read: 'Read' }[
        kind ?? 'watch'
      ];
      await expect(
        page
          .locator('.action-bar[data-ready]')
          .getByRole('link', { name: word, exact: true })
      ).toHaveAttribute('aria-current', 'page');
      await expect(
        page.getByRole('heading', { level: 1, name: word })
      ).toBeVisible();

      // Browse remembers the kind you were last in, while it has pieces here
      // (this org has no article, so Read would not be kept).
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/listen'));
      await expect(
        page.locator('[data-kind-view="listen"][data-ready]')
      ).toBeVisible();
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/browse'));
      await expect(page).toHaveURL(/\/listen$/);
    });

    test('a kind by topic: the side panel lists each topic with the count its shelf states', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'of-blood-and-bones', '/watch'));
      const view = page.locator('[data-kind-view="watch"][data-ready]');
      await expect(view).toBeVisible();
      const mode = await view.getAttribute('data-mode');
      test.skip(
        mode !== 'shelves',
        `the seed's videos draw ${mode}, not shelves`
      );

      const panel = page.locator('[data-kind-panel]');
      await expect(panel).toBeVisible();
      // The pinned row is the narrower screens'.
      await expect(page.locator('[data-kind-row]')).toBeHidden();
      for (const shelf of await page
        .locator('[data-shelf]:not([data-shelf=""])')
        .all()) {
        // The heading's "›" is drawn, not named.
        const name = (
          await shelf.getByRole('heading', { level: 2 }).innerText()
        )
          .replace('›', '')
          .trim();
        const said = lead(await shelf.locator('.ks__count').innerText());
        const item = panel.getByRole('button', {
          name: new RegExp(`^${name}\\b`),
        });
        expect(lead(await item.locator('.kv-n').innerText())).toBe(said);
        // Twelve at most on a shelf.
        expect(
          await shelf.locator('.cc, .sc, [data-card]').count()
        ).toBeLessThanOrEqual(12);
      }
    });

    test('the counts follow the filters, and Clear brings everything back', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'of-blood-and-bones', '/watch'));
      const view = page.locator('[data-kind-view="watch"][data-ready]');
      await expect(view).toBeVisible();
      test.skip(
        (await view.getAttribute('data-tools')) === null,
        'under six videos: one grid'
      );

      const panel = page.locator('[data-kind-panel]');
      const sum = panel.locator('.kv-part__sum');
      const all = lead(await sum.innerText());
      const length = panel.getByRole('group', { name: 'Length' });
      const choice = length.locator('button:not([disabled])').first();
      const leaves = lead(await choice.locator('.kf__n').innerText());
      await choice.click();
      await expect(page).toHaveURL(/[?&]len=(short|mid|long)/);
      await expect(sum).toContainText(
        leaves === all ? `${all}` : `${leaves} of ${all}`
      );
      for (const n of await panel
        .locator('.kv-topic-item .kv-n')
        .allInnerTexts()) {
        expect(Number(n)).toBeLessThanOrEqual(leaves);
      }
      await panel.getByRole('button', { name: 'Clear', exact: true }).click();
      await expect(page).not.toHaveURL(/len=/);
      await expect(sum).toHaveText(new RegExp(`^${all} `));
    });

    test('See all opens a topic as a grid of 24, and All topics brings the shelves back', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'of-blood-and-bones', '/watch'));
      await expect(
        page.locator('[data-kind-view="watch"][data-ready]')
      ).toBeVisible();
      const seeAll = page
        .getByRole('button', { name: /^See all \d+$/ })
        .first();
      test.skip(
        (await seeAll.count()) === 0,
        'no shelf holds more than a view'
      );
      await seeAll.click();
      await expect(page).toHaveURL(/[?&]topic=/);
      await expect(
        page.locator('[data-kind-view][data-mode="grid"] .kv-grid > li')
      ).not.toHaveCount(0);
      expect(await page.locator('.kv-grid > li').count()).toBeLessThanOrEqual(
        24
      );
      await page.goBack();
      await expect(
        page.locator('[data-kind-view][data-mode="shelves"]')
      ).toBeVisible();
    });

    test('from 1024 to 1279 the bar holds Topic and Filters, in place of the pinned row', async ({
      page,
      baseURL,
    }) => {
      await page.setViewportSize({ width: 1100, height: 900 });
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'of-blood-and-bones', '/watch'));
      const view = page.locator('[data-kind-view="watch"][data-ready]');
      await expect(view).toBeVisible();
      test.skip(
        (await view.getAttribute('data-tools')) === null,
        'under six videos: one grid'
      );

      await expect(page.locator('[data-kind-row]')).toBeHidden();
      await expect(page.locator('[data-kind-panel]')).toBeHidden();
      const bar = page.locator('.action-bar[data-ready]');
      await bar.getByRole('button', { name: /^Filters/ }).click();
      await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible();
      await page.keyboard.press('Escape');
      await bar.getByRole('button', { name: 'All topics' }).click();
      await expect(page.getByRole('dialog', { name: 'Topics' })).toBeVisible();
    });

    test('on a phone: one pinned row of Filters, Open to me and the topics; Open to me keeps what you can play', async ({
      page,
      baseURL,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'of-blood-and-bones', '/watch'));
      const view = page.locator('[data-kind-view="watch"][data-ready]');
      await expect(view).toBeVisible();
      test.skip(
        (await view.getAttribute('data-tools')) === null,
        'under six videos: one grid'
      );

      const row = page.locator('[data-kind-row]');
      await expect(row).toBeVisible();
      await expect(page.locator('[data-kind-panel]')).toBeHidden();
      await expect(row.getByRole('button', { name: /^Filters/ })).toBeVisible();
      // The row slides inside itself: the page never scrolls sideways.
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(390);

      const open = row.locator('[data-open-toggle]');
      test.skip(
        (await open.count()) === 0,
        'everything is open to this member'
      );
      await open.click();
      await expect(page).toHaveURL(/[?&]who=open/);
      // Nothing left on the page says what it takes.
      await expect(view.locator('.cc__takes, .price-badge__label')).toHaveCount(
        0
      );

      // Filters opens only the filters, ending with Show.
      await row.getByRole('button', { name: /^Filters/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Filters' });
      await expect(sheet).toBeVisible();
      await expect(
        sheet.getByRole('button', {
          name: /^(Show \d+ videos?|Nothing matches)$/,
        })
      ).toBeVisible();
    });
  });

test.describe
  .serial('A topic’s own page (Codex-4mxee.6.2)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    const BONES = 'of-blood-and-bones';

    test('a visitor who opens a topic’s page goes to Explore with the same topic', async ({
      page,
      baseURL,
    }) => {
      await page.goto(orgUrl(baseURL ?? '', BONES, '/topics/healing'));
      await expect(page).toHaveURL(/\/explore\?category=healing$/);
    });

    test('its parts, in their order: the top, then portals, picks, new, makers, everything, other topics', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/topics/healing'));
      const topic = page.locator('[data-topic-page="healing"]');
      await expect(topic).toBeVisible();
      await expect(
        topic.getByRole('heading', { level: 1, name: 'Healing' })
      ).toBeVisible();
      await expect(topic.locator('.tm__kicker')).toHaveText(/^A topic at /);

      const order = ['portals', 'picked', 'new', 'makers', 'all', 'others'];
      const parts = await topic
        .locator('[data-part]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-part')));
      expect(parts).toEqual(order.filter((part) => parts.includes(part)));
      expect(parts).toContain('all');
      await expect(
        topic.getByRole('heading', { level: 2, name: 'Everything in Healing' })
      ).toBeVisible();

      // The action bar holds its jumps and names its search for it.
      const bar = page.locator('.action-bar[data-ready]');
      await expect(
        bar.getByRole('navigation', { name: 'On this page' })
      ).toBeVisible();
      await expect(
        bar.getByRole('button', { name: 'Search Healing' })
      ).toBeVisible();
      await bar.getByRole('button', { name: /^Everything, \d+$/ }).click();
      await expect(
        topic.getByRole('heading', { level: 2, name: 'Everything in Healing' })
      ).toBeFocused();
    });

    test('a maker’s tap shows only their work in Everything', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/topics/healing'));
      const makers = page.locator('[data-part="makers"] .tpg-maker');
      test.skip(
        (await makers.count()) < 2,
        'one maker: their page, no narrowing'
      );
      await makers.first().click();
      await expect(page).toHaveURL(/[?&]by=/);
      const all = page.locator('[data-part="all"]');
      await expect(all.locator('[data-by-chip]')).toBeVisible();
      await all.locator('[data-by-chip]').click();
      await expect(page).not.toHaveURL(/[?&]by=/);
    });

    test('Everything is a grid of four from 1024 and a list of rows on a phone; Other topics are plates', async ({
      page,
      baseURL,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/topics/healing'));
      const cards = page.locator('[data-part="all"] .te__grid .sc');
      await expect(cards.first()).toBeVisible();
      await expect(cards.first()).not.toHaveAttribute('data-layout', 'row');
      const plates = page.locator(
        '[data-part="others"] a.tpl-plate[data-topic-way]'
      );
      await expect(plates.first()).toHaveAttribute('href', /\/topics\//);

      await page.setViewportSize({ width: 390, height: 844 });
      await expect(cards.first()).toHaveAttribute('data-layout', 'row');
      // The page never scrolls sideways on a phone, once the shrink has
      // settled (a transition holds it 6px wide for its first moments).
      await expect
        .poll(() =>
          page.evaluate(() => document.body.scrollWidth - window.innerWidth)
        )
        .toBeLessThanOrEqual(0);
    });

    test('an unknown topic is the app’s 404 page, not an empty page', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      const response = await page.goto(
        orgUrl(baseURL ?? '', BONES, '/topics/no-such-topic')
      );
      expect(response?.status()).toBe(404);
      await expect(page.locator('[data-topic-page]')).toHaveCount(0);
    });

    test('For you’s topic tiles and a kind view’s topic headings open the topic’s page', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      const tile = page.locator('[data-part="topics"] a.fy-tp').first();
      await expect(tile).toBeVisible();
      await expect(tile).toHaveAttribute('href', /^\/topics\/[\p{L}\p{N}-]+$/u);
      await tile.click();
      await expect(page.locator('[data-topic-page]')).toBeVisible();

      await page.goto(orgUrl(baseURL ?? '', BONES, '/listen'));
      const heading = page.locator('[data-shelf] .ks__link').first();
      test.skip(
        (await heading.count()) === 0,
        'no shelves among the recordings'
      );
      await heading.click();
      await expect(page).toHaveURL(/\/topics\//);
      await expect(page.locator('[data-topic-page]')).toBeVisible();
    });
  });

test.describe
  .serial('Moves into and between topics (Codex-4mxee.6.3)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    const BONES = 'of-blood-and-bones';

    /** Records every move the page marks, and every part it names, from now on. */
    async function recordMoves(page: Page) {
      await page.evaluate(() => {
        const seen: { moves: string[]; names: string[] } = {
          moves: [],
          names: [],
        };
        (window as unknown as { __moves: typeof seen }).__moves = seen;
        new MutationObserver((records) => {
          for (const record of records) {
            const el = record.target as HTMLElement;
            if (
              record.attributeName === 'data-topic-move' &&
              el.dataset.topicMove
            ) {
              seen.moves.push(el.dataset.topicMove);
            }
            const name = el.style?.viewTransitionName;
            if (
              record.attributeName === 'style' &&
              name?.startsWith('topic-')
            ) {
              seen.names.push(`${name}:${el.className}`);
            }
          }
        }).observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-topic-move', 'style'],
          subtree: true,
        });
      });
    }
    const recorded = (page: Page) =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __moves: { moves: string[]; names: string[] };
            }
          ).__moves
      );
    /** Once a move has landed, no part keeps its name. */
    const namedNow = (page: Page) =>
      page.evaluate(
        () =>
          [
            ...document.querySelectorAll<HTMLElement>(
              '[data-topic-way], [data-topic-top], [data-topic-pic]'
            ),
          ].filter((el) => el.style.viewTransitionName !== '').length
      );

    test('opening a topic grows its tile into the page, named for that navigation only', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      const tile = page
        .locator('[data-part="topics"] a.fy-tp[data-topic-way]')
        .first();
      await expect(tile).toBeVisible();
      await recordMoves(page);
      await tile.click();
      await expect(
        page.locator('[data-topic-page] [data-topic-top]')
      ).toBeVisible();

      const { moves, names } = await recorded(page);
      expect(moves).toEqual(['in']);
      expect(names.some((n) => n.startsWith('topic-card:fy-tp'))).toBe(true);
      expect(names.some((n) => n.startsWith('topic-card:tm__in'))).toBe(true);
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.dataset.topicMove ?? null
          )
        )
        .toBeNull();
      expect(await namedNow(page)).toBe(0);
    });

    test('between topics the page moves; back out of a topic goes back into its way in', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/topics/healing'));
      const other = page
        .locator('[data-part="others"] a.tpl-plate[data-topic-way]')
        .first();
      // Pressed before the page answers, a link is a whole new page: no move.
      await expect(page.locator('.action-bar[data-ready]')).toBeVisible();
      await other.scrollIntoViewIfNeeded();
      await recordMoves(page);
      await other.click();
      await expect(page).not.toHaveURL(/\/topics\/healing$/);
      await expect(
        page.locator('[data-topic-page] [data-topic-top]')
      ).toBeVisible();
      expect((await recorded(page)).moves).toEqual(['in']);
      // Let it land: gone back from mid-move, the page goes with no move.
      await expect(page.locator('html[data-topic-move]')).toHaveCount(0);

      await recordMoves(page);
      await page.goBack();
      await expect(page).toHaveURL(/\/topics\/healing$/);
      // Going back, the address changes first and the move is marked after.
      await expect
        .poll(async () => (await recorded(page)).moves)
        .toEqual(['in']);
      await expect.poll(() => namedNow(page)).toBe(0);
    });

    test('Reduce Motion: no move at all', async ({ page, baseURL }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      const tile = page
        .locator('[data-part="topics"] a.fy-tp[data-topic-way]')
        .first();
      await expect(tile).toBeVisible();
      await recordMoves(page);
      await tile.click();
      await expect(page.locator('[data-topic-page]')).toBeVisible();
      const { moves, names } = await recorded(page);
      expect(moves).toEqual([]);
      expect(names).toEqual([]);
    });
  });

test.describe
  .serial('Search, a screen of its own (Codex-4mxee.7.1)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    const BONES = 'of-blood-and-bones';
    const screen = (page: Page) =>
      page.locator('[data-search-screen]:not([hidden])');

    async function openSearch(
      page: Page,
      baseURL: string | undefined,
      path: string
    ) {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, path));
      await expect(page.locator('.action-bar[data-ready]')).toBeVisible();
      await page.locator('.action-bar__search').click();
      await expect(screen(page)).toBeVisible();
    }

    test('the Search button opens the screen, its field focused; Back closes it', async ({
      page,
      baseURL,
    }) => {
      await openSearch(page, baseURL, '/');
      await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible();
      await expect(screen(page).locator('input[type="search"]')).toBeFocused();
      await expect(screen(page).getByText(/^Searching all of /)).toBeVisible();
      await page.goBack();
      await expect(screen(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/$/);
    });

    test('from Watch it starts on Videos, as a chip; Search all takes it off', async ({
      page,
      baseURL,
    }) => {
      await openSearch(page, baseURL, '/watch');
      const field = screen(page).locator('input[type="search"]');
      await expect(field).toHaveAttribute('placeholder', 'Search videos');
      await expect(
        screen(page).getByRole('button', { name: 'In Videos, remove' })
      ).toBeVisible();
      await screen(page)
        .getByRole('button', { name: /^Search all of / })
        .click();
      await expect(
        screen(page).getByRole('button', { name: 'In Videos, remove' })
      ).toHaveCount(0);
      await expect(field).toHaveAttribute('placeholder', /^Search all of /);
    });

    test('before you type: topics are ways into their page, with the move markers, and Back returns', async ({
      page,
      baseURL,
    }) => {
      await openSearch(page, baseURL, '/');
      const topic = screen(page).locator('a.sr-cover[data-topic-way]').first();
      await expect(topic).toHaveAttribute(
        'href',
        /^\/topics\/[\p{L}\p{N}-]+$/u
      );
      await expect(topic.locator('[data-topic-pic]')).toHaveCount(1);
      await expect(
        screen(page).getByRole('heading', { name: 'Popular this week' })
      ).toBeVisible();
      await topic.click();
      await expect(page.locator('[data-topic-page]')).toBeVisible();
      await expect(screen(page)).toHaveCount(0);
      await page.goBack();
      await expect(screen(page)).toBeVisible();
    });

    test('with words: a best match, then the kinds; Enter keeps the search in this browser only', async ({
      page,
      baseURL,
    }) => {
      const sent: string[] = [];
      page.on('request', (request) => sent.push(request.url()));
      await openSearch(page, baseURL, '/');
      const field = screen(page).locator('input[type="search"]');
      await field.fill('breath');
      await expect(
        screen(page).getByRole('heading', {
          name: /^(Best match|The one match)$/,
        })
      ).toBeVisible();
      await expect(screen(page).locator('mark').first()).toBeVisible();
      await field.press('Enter');
      await expect(page).not.toHaveURL(/\/$/);
      const kept = await page.evaluate(() =>
        localStorage.getItem('codex-search-recent')
      );
      expect(kept).toContain('breath');
      // Never sent anywhere: the recent searches live in this browser.
      expect(sent.filter((url) => url.includes('codex-search-recent'))).toEqual(
        []
      );
      await page.goBack();
      await expect(screen(page)).toBeVisible();
      await expect(field).toHaveValue('breath');
    });

    test('below the floor nothing is searched', async ({ page, baseURL }) => {
      const searches: string[] = [];
      page.on('request', (request) => {
        if (request.url().includes('/searchOrg')) searches.push(request.url());
      });
      await openSearch(page, baseURL, '/');
      await screen(page).locator('input[type="search"]').fill('br');
      await expect(
        screen(page).getByText('Type 3 letters or more to search.')
      ).toBeVisible();
      await page.waitForTimeout(600);
      expect(searches).toEqual([]);
    });

    test('a failed search says so and keeps its box; it never reads as no results', async ({
      page,
      baseURL,
    }) => {
      await page.route('**/_app/remote/**/searchOrg**', (route) =>
        route.fulfill({ status: 500, body: 'down' })
      );
      await openSearch(page, baseURL, '/');
      await screen(page).locator('input[type="search"]').fill('breath');
      const failed = screen(page).getByRole('alert');
      await expect(failed).toContainText('Search didn’t answer');
      await expect(
        failed.getByRole('button', { name: 'Try again' })
      ).toBeVisible();
      await expect(screen(page).getByText(/^Nothing matches/)).toHaveCount(0);
    });

    test('on a phone the dock’s Search opens it over everything; Cancel closes it', async ({
      page,
      baseURL,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await expect(
        page.locator('.dock[data-inside][data-ready]')
      ).toBeVisible();
      await page.locator('.dock__search').click();
      await expect(screen(page)).toBeVisible();
      await expect(screen(page).locator('input[type="search"]')).toBeFocused();
      await expect(page.locator('.dock')).toHaveAttribute('inert', '');
      await screen(page).getByRole('button', { name: 'Cancel' }).click();
      await expect(screen(page)).toHaveCount(0);
      await expect(page.locator('.dock')).not.toHaveAttribute('inert', '');
    });
  });

test.describe
  .serial('Your library, one page (Codex-4mxee.7.2)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    const BONES = 'of-blood-and-bones';
    const ORDER = [
      'progress',
      'portals',
      'saved',
      'bought',
      'finished',
      'history',
    ];

    async function openLibrary(
      page: Page,
      baseURL: string | undefined,
      search = ''
    ) {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, `/library${search}`));
      await expect(page.locator('[data-library][data-ready]')).toBeVisible();
    }

    test('a part for each kind of thing that is yours, in order, History last', async ({
      page,
      baseURL,
    }) => {
      await openLibrary(page, baseURL);
      await expect(page.locator('h1')).toHaveText('Your library');
      const parts = page.locator('[data-library-part]');
      await expect(parts.first()).toBeVisible();
      const shown = await parts.evaluateAll((els) =>
        els.map((el) => (el as HTMLElement).dataset.libraryPart ?? '')
      );
      expect(shown).toEqual(ORDER.filter((part) => shown.includes(part)));
      // Each row says its kind to a screen reader, and opens a page.
      const row = page.locator('[data-library-row]').first();
      await expect(row.locator('.sr-only')).toHaveCount(1);
      await expect(row).toHaveAttribute('href', /\/(content|journeys)\//);
    });

    test('a part opens on its own page from the bar; moving between parts, Back is the whole library', async ({
      page,
      baseURL,
    }) => {
      await openLibrary(page, baseURL);
      const nav = page
        .locator('.action-bar')
        .getByRole('navigation', { name: 'Your library' });
      await expect(
        nav.getByRole('link', { name: /^Everything/ })
      ).toHaveAttribute('aria-current', 'page');
      const links = nav.locator('a[href*="part="]');
      await expect.poll(() => links.count()).toBeGreaterThan(1);
      await links.nth(0).click();
      await expect(page).toHaveURL(/part=/);
      const first = page.url();
      await nav.locator('a[href*="part="]:not([aria-current])').first().click();
      await expect(page).not.toHaveURL(first);
      await page.goBack();
      await expect(page).toHaveURL(/\/library$/);
      await expect(page.locator('h1')).toHaveText('Your library');
    });

    test('History has its own page, with the way back', async ({
      page,
      baseURL,
    }) => {
      await openLibrary(page, baseURL, '?part=history');
      await expect(page.locator('h1')).toHaveText('History');
      await expect(page.locator('.lb-back a')).toHaveAttribute(
        'href',
        '/library'
      );
    });

    test('on a phone, a part opened cold shows its own chip, marked, in the pinned row', async ({
      page,
      baseURL,
      browser,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openLibrary(page, baseURL);
      const row = page.locator('[data-library-bar] .lb-bar__chips');
      // The last part they have: the furthest along the row.
      const last = row.locator('a[data-part-chip]:not([data-part-chip=""])');
      await expect(last.first()).toBeAttached();
      const part = await last.last().getAttribute('data-part-chip');

      // A fresh browser holds no library: the chip arrives with the read.
      const fresh = await browser.newContext({
        viewport: { width: 390, height: 844 },
      });
      const cold = await fresh.newPage();
      await openLibrary(cold, baseURL, `?part=${part}`);
      await expect(
        cold.locator(`[data-library-part="${part}"] [data-library-row]`).first()
      ).toBeVisible();
      const coldRow = cold.locator('[data-library-bar] .lb-bar__chips');
      const chip = coldRow.locator(`[data-part-chip="${part}"]`);
      await expect(chip).toHaveAttribute('aria-current', 'page');
      await expect
        .poll(async () => {
          const [r, c] = await Promise.all([
            coldRow.boundingBox(),
            chip.boundingBox(),
          ]);
          return (
            !!r && !!c && c.x >= r.x - 1 && c.x + c.width <= r.x + r.width + 1
          );
        })
        .toBe(true);
      await fresh.close();
    });

    test('Search from Your library looks in your library', async ({
      page,
      baseURL,
    }) => {
      await openLibrary(page, baseURL);
      await expect(page.locator('.action-bar__search')).toHaveAccessibleName(
        'Search your library'
      );
      await page.locator('.action-bar__search').click();
      const screen = page.locator('[data-search-screen]:not([hidden])');
      await expect(screen).toBeVisible();
      await expect(
        screen.getByRole('button', { name: 'In your library, remove' })
      ).toBeVisible();
    });

    test('the sidebar folds Your portals and History; the choice holds on the next page', async ({
      page,
      baseURL,
    }) => {
      await openLibrary(page, baseURL);
      const history = page.locator('.rail-history');
      const toggle = history.getByRole('button', { name: 'History' });
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('#rail-history-body')).toBeHidden();
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await expect(
        page.locator('.rail-history').getByRole('button', { name: 'History' })
      ).toHaveAttribute('aria-expanded', 'false');
      await page
        .locator('.rail-history')
        .getByRole('button', { name: 'History' })
        .click();
      await expect(page.locator('#rail-history-body')).toBeVisible();
    });

    // Last of the signed-in cases: it clears the seed viewer's History here
    // for the rest of the run (nothing comes back until a new finish).
    test('Clear your history empties History and the sidebar’s at once, and it holds', async ({
      page,
      baseURL,
    }) => {
      await openLibrary(page, baseURL, '?part=history');
      const part = page.locator('[data-library-part="history"]');
      const rows = part.locator('[data-library-row]');
      await expect(
        part.locator(':is([data-library-row], .lb-empty)').first()
      ).toBeVisible();
      test.skip(
        (await rows.count()) === 0,
        'The seed viewer has nothing finished here (a retry after a clear).'
      );

      // H does not ask first: one press clears it.
      await part.getByRole('button', { name: 'Clear your history' }).click();
      await expect(rows).toHaveCount(0);
      await expect(page.locator('.rail-history__row')).toHaveCount(0);
      await expect(part.locator('.lb-empty')).toHaveText(
        'What you play to the end shows here, to come back to.'
      );
      await expect(page.locator('h1')).toBeFocused();

      // The server kept it: a fresh read is still clear.
      await page.reload();
      await expect(page.locator('[data-library][data-ready]')).toBeVisible();
      await expect(part.locator('.lb-empty')).toBeVisible();
      await expect(page.locator('.rail-history__row')).toHaveCount(0);
    });

    test('a visitor is sent to log in first', async ({ browser, baseURL }) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(orgUrl(baseURL ?? '', BONES, '/library'));
      await expect(page).toHaveURL(/\/login\?redirect=%2Flibrary/);
      await context.close();
    });

    // Signing in moves on with no new document, so the library is asked for
    // before the browser is emptied for whoever came: that answer was thrown
    // away, and the page said it had not loaded. Only a browser has the order.
    test('signing in on the way there, a browser that kept nothing has it at the first look', async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(orgUrl(baseURL ?? '', BONES, '/library'));
      await expect(page).toHaveURL(/\/login\?redirect=%2Flibrary/);
      // Awake: Kit takes scrolling over once it has hydrated. Pressed sooner,
      // the form posts by itself and a new document hides what is asked here.
      await expect
        .poll(() => page.evaluate(() => history.scrollRestoration))
        .toBe('manual');
      await page.evaluate(() => {
        (window as unknown as { __signIn: true }).__signIn = true;
      });
      await page.fill('input[name="email"]', SEED_VIEWER.email);
      await page.fill('input[name="password"]', SEED_VIEWER.password);
      await page.getByTestId('login-submit-button').click();

      await expect(page).toHaveURL(orgUrl(baseURL ?? '', BONES, '/library'));
      expect(
        await page.evaluate(() => '__signIn' in window),
        'still the document they signed in on'
      ).toBe(true);
      await expect(page.locator('[data-library-row]').first()).toBeVisible();
      await expect(
        page.getByRole('main').getByRole('button', { name: 'Try again' })
      ).toHaveCount(0);
      await expect
        .poll(
          () =>
            page.evaluate(
              () =>
                Object.keys(
                  JSON.parse(localStorage.getItem('codex-library') ?? '{}')
                ).length
            ),
          { message: 'the rows this browser keeps' }
        )
        .toBeGreaterThan(0);
      await context.close();
    });
  });

test.describe
  .serial('The player that carries on (Codex-4mxee.8)', () => {
    // These hold whether or not the stream plays: a refused or failed stream
    // still shows the small player, saying why. Prototype H: pgo=here,
    // pbar=float, pdock=fuse.
    const BONES = 'of-blood-and-bones';
    const shell = (page: Page) => page.locator('[data-player]');
    const firstPlay = (page: Page) =>
      page.locator('button.sc__cta[data-play-id]').first();

    async function pressOn(
      page: Page,
      baseURL: string | undefined,
      path: string
    ) {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, path));
      await answers(page);
      await expect(firstPlay(page)).toBeVisible();
      const at = page.url();
      await firstPlay(page).click();
      return at;
    }

    test.describe('at 1440', () => {
      test.use({ viewport: { width: 1440, height: 900 } });

      test('Watch on a card starts it small, where you are (8.2)', async ({
        page,
        baseURL,
      }) => {
        const at = await pressOn(page, baseURL, '/watch');
        await expect(shell(page)).toHaveAttribute('data-show', '');
        await expect(shell(page)).toHaveAttribute('data-kind', 'video');
        await expect(shell(page)).toHaveAttribute('data-spot', 'tr');
        expect(page.url()).toBe(at);
      });

      test('it carries on to another page: the same player, not a copy (8.1)', async ({
        page,
        baseURL,
      }) => {
        await pressOn(page, baseURL, '/watch');
        await expect(shell(page)).toHaveAttribute('data-show', '');
        await shell(page).evaluate((el) => {
          (window as unknown as { __e8: Element }).__e8 = el;
        });
        await page
          .getByRole('link', { name: 'For you', exact: true })
          .first()
          .click();
        await expect(page).not.toHaveURL(/\/watch$/);
        await expect(shell(page)).toHaveAttribute('data-show', '');
        expect(
          await shell(page).evaluate(
            (el) => (window as unknown as { __e8: Element }).__e8 === el
          )
        ).toBe(true);
      });

      test('a closed player stays closed (8.2)', async ({ page, baseURL }) => {
        await pressOn(page, baseURL, '/watch');
        await expect(shell(page)).toHaveAttribute('data-show', '');
        await shell(page).locator('[data-pl="stop"]').click();
        await expect(shell(page)).not.toHaveAttribute('data-show', '');
        await page
          .getByRole('link', { name: 'For you', exact: true })
          .first()
          .click();
        await expect(page).not.toHaveURL(/\/watch$/);
        await expect(shell(page)).not.toHaveAttribute('data-show', '');
        await expect(page.locator('[data-now-playing]')).toHaveCount(0);
      });

      test('a recording docks into the bar, and Up next opens from it (8.3)', async ({
        page,
        baseURL,
      }) => {
        await pressOn(page, baseURL, '/listen');
        const bar = page.locator('.action-bar');
        await expect(bar.locator('[data-now-playing]')).toBeVisible();
        const queue = bar.locator('[data-pl="queue"]');
        await expect(queue).toHaveAttribute('aria-label', /^Up next, \d+$/);
        await queue.click();
        await expect(queue).toHaveAttribute('aria-expanded', 'true');
        const panel = page.locator('.un-panel');
        await expect(panel).toBeVisible();
        await expect(panel.locator('.un-row').first()).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(panel).toBeHidden();
        await expect(queue).toBeFocused();
      });
    });

    test.describe('on a phone', () => {
      test.use({ viewport: { width: 390, height: 844 } });

      test('a recording fuses into the dock beside Watch, Listen and Read (8.2)', async ({
        page,
        baseURL,
      }) => {
        await pressOn(page, baseURL, '/listen');
        const kinds = page.locator('.dock__kinds');
        await expect(kinds).toHaveAttribute('data-fused', '');
        await expect(kinds.locator('[data-now-playing]')).toBeVisible();
        await expect(kinds.getByRole('link', { name: 'Watch' })).toBeVisible();
        await expect(shell(page)).not.toHaveAttribute('data-show', '');
      });

      test('a video sits top right, over the page (8.2)', async ({
        page,
        baseURL,
      }) => {
        await pressOn(page, baseURL, '/watch');
        await expect(shell(page)).toHaveAttribute('data-show', '');
        await expect(shell(page)).toHaveAttribute('data-spot', 'tr');
        await expect(shell(page)).toHaveAttribute('data-narrow', '');
      });
    });
  });

test.describe
  .serial('The piece page (Codex-4mxee.9)', () => {
    // Prototype H's decided defaults: psheet=grow (a phone's card opens a
    // peek you pull up), plook=side (Up next and More beside the piece).
    const BONES = 'of-blood-and-bones';
    const cardLink = (page: Page) =>
      page.locator('#main-content a.sc__link').first();
    const sheet = (page: Page) => page.locator('[data-piece-peek]');

    async function onWatch(page: Page, baseURL: string | undefined) {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/watch'));
      await answers(page);
      await expect(cardLink(page)).toBeVisible();
    }

    async function openPeek(page: Page, baseURL: string | undefined) {
      await onWatch(page, baseURL);
      const title = (await cardLink(page).textContent())?.trim() ?? '';
      await cardLink(page).click();
      await expect(sheet(page).locator('.piece-actions')).toBeVisible();
      await expect(sheet(page)).toHaveAttribute('data-snap', 'peek');
      return title;
    }

    /** A mouse pull on the sheet, from low on it (positive dy is down). */
    async function pull(page: Page, dy: number) {
      const box = await sheet(page).boundingBox();
      if (!box) throw new Error('no sheet');
      const x = box.x + box.width / 2;
      const y = Math.min(box.y + 160, box.y + box.height - 40);
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(x, y + (dy * i) / 12);
      await page.mouse.up();
    }

    test.describe('on a phone', () => {
      test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

      test('a card opens its page as a peek; Back closes it, and focus is on the card again (9.1)', async ({
        page,
        baseURL,
      }) => {
        const title = await openPeek(page, baseURL);
        await expect(page).toHaveURL(/\/content\//);
        await expect(sheet(page).locator(':focus')).toHaveCount(1);
        await page.goBack();
        await expect(sheet(page)).toHaveCount(0);
        await expect(page).toHaveURL(/\/watch$/);
        await expect(cardLink(page)).toBeFocused();
        await expect(cardLink(page)).toHaveText(title);
      });

      test('pull it up into the page; the glass chevron brings it back to the peek (9.1)', async ({
        page,
        baseURL,
      }) => {
        await openPeek(page, baseURL);
        await pull(page, -400);
        await expect(sheet(page)).toHaveAttribute('data-snap', 'full');
        await expect(sheet(page).locator('#pcTitle')).toBeFocused();
        const chevron = sheet(page).locator('.piece-top__chevron');
        await expect(chevron).toBeVisible();
        // A press just after the pull is taken for its end (400 ms), so a
        // press sooner than a person's is made again.
        await expect(async () => {
          await chevron.click({ timeout: 1_000 });
          await expect(sheet(page)).toHaveAttribute('data-snap', 'peek', {
            timeout: 1_000,
          });
        }).toPass();
      });

      test('a pull down, a tap above it, or Escape puts the peek away (9.1)', async ({
        page,
        baseURL,
      }) => {
        await openPeek(page, baseURL);
        await page.keyboard.press('Escape');
        await expect(sheet(page)).toHaveCount(0);
        await cardLink(page).click();
        await expect(sheet(page).locator('.piece-actions')).toBeVisible();
        await page.mouse.click(195, 30);
        await expect(sheet(page)).toHaveCount(0);
        await expect(page).toHaveURL(/\/watch$/);
      });

      test('reduced motion: the peek opens with no slide (9.1)', async ({
        page,
        baseURL,
      }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await openPeek(page, baseURL);
        expect(
          await sheet(page).evaluate(
            (el) => getComputedStyle(el).transitionDuration
          )
        ).toMatch(/^0s/);
      });

      test('a direct link opens the whole page, server-drawn, under no frame bars (9.1)', async ({
        page,
        baseURL,
      }) => {
        await onWatch(page, baseURL);
        const href = (await cardLink(page).getAttribute('href')) ?? '';
        await page.goto(new URL(href, page.url()).href);
        await expect(page.locator('[data-look="piece"]')).toBeVisible();
        await expect(sheet(page)).toHaveCount(0);
        await expect(page.locator('.piece-top__chevron')).toBeVisible();
        const html = await (await page.request.get(page.url())).text();
        expect(html).toContain('data-look="piece"');
      });
    });

    test.describe('at 1440', () => {
      test.use({ viewport: { width: 1440, height: 900 } });

      test('a card opens the whole page, and Back says where (9.1, 9.2)', async ({
        page,
        baseURL,
      }) => {
        await onWatch(page, baseURL);
        await cardLink(page).click();
        await expect(page).toHaveURL(/\/content\//);
        await expect(sheet(page)).toHaveCount(0);
        await expect(page.locator('.piece-top__back')).toHaveText(
          'Back to Watch'
        );
        await page.locator('.piece-top__back').click();
        await expect(page).toHaveURL(/\/watch$/);
      });

      test('one hero, one row of actions, the maker, About, and More beside it (9.2)', async ({
        page,
        baseURL,
      }) => {
        await onWatch(page, baseURL);
        await cardLink(page).click();
        await expect(page.locator('.piece-actions')).toBeVisible();
        await expect(
          page.locator('.pc-col .content-detail__player')
        ).toHaveCount(1);
        await expect(
          page.locator('.piece-actions [data-pc="share"]')
        ).toBeVisible();
        await expect(page.locator('[data-pc="creator"]')).toBeVisible();
        await expect(page.locator('.piece-about')).toBeVisible();
        await expect(page.locator('aside.pc-aside')).toContainText('More from');
      });

      test('Save keeps it, and a second press lets it go (9.2)', async ({
        page,
        baseURL,
      }) => {
        await onWatch(page, baseURL);
        await cardLink(page).click();
        const save = page.locator('[data-pc="save"]');
        const was = await save.getAttribute('aria-pressed');
        await save.click();
        await expect(save).not.toHaveAttribute('aria-pressed', was ?? '');
        await save.click();
        await expect(save).toHaveAttribute('aria-pressed', was ?? '');
      });

      test('a card beside the piece starts it small, where you are (9.3)', async ({
        page,
        baseURL,
      }) => {
        await onWatch(page, baseURL);
        await cardLink(page).click();
        const play = page
          .locator('aside.pc-aside button.sc__cta[data-play-id]')
          .first();
        await expect(play).toBeVisible();
        const at = page.url();
        const pressed = await play.getAttribute('data-play-id');
        expect(pressed).not.toBe('');
        await play.click();
        // A film floats; a recording joins the action bar.
        await expect(
          page.locator('[data-player]:is([data-show], [data-docked])')
        ).toBeAttached();
        expect(page.url()).toBe(at);
      });

      test('the cards in a row of More are one height (round 3)', async ({
        page,
        baseURL,
      }) => {
        // The row holding the last card: a list item's prose margin, and a
        // card that kept its own height in a stretched item, made it uneven.
        await loginAsSeedViewer(page, { navigateTo: null });
        await page.goto(
          orgUrl(baseURL ?? '', BONES, '/content/morning-somatic-flow')
        );
        const cards = page.locator('.piece-more__row > li > .sc-scope');
        await expect(cards.first()).toBeVisible();
        const boxes = await cards.evaluateAll((all) =>
          all.map((el) => {
            const r = el.getBoundingClientRect();
            return { top: Math.round(r.top), height: Math.round(r.height) };
          })
        );
        const rows = new Map<number, number[]>();
        for (const box of boxes) {
          rows.set(box.top, [...(rows.get(box.top) ?? []), box.height]);
        }
        for (const heights of rows.values()) {
          expect(
            Math.max(...heights) - Math.min(...heights)
          ).toBeLessThanOrEqual(1);
        }
      });
    });
  });

/**
 * The portals' world (Codex-4mxee.10.1, 10.3): every portal card carries its
 * world, a card on the org's style stands on it (smoke: a world), and Your
 * portal is dark, on its own. The world's frames need a GPU, so these hold to
 * what the markup says; the frame counts are lanes/tools/probe-e10.cjs's.
 */
test.describe('The portals’ world (Codex-4mxee.10.3)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  const BONES = 'of-blood-and-bones';
  const WORLD = /^(mist|depths|water|night)$/;

  test('each portal card on Portals names its world and, on smoke, stands on it', async ({
    page,
    baseURL,
  }) => {
    await loginAsSeedViewer(page, { navigateTo: null });
    await page.goto(orgUrl(baseURL ?? '', BONES, '/portals'));
    const cards = page.locator('.sc[data-kind="portal"]');
    await expect(cards.first()).toBeVisible();
    for (const card of await cards.all()) {
      await expect(card).toHaveAttribute('data-world', WORLD);
      await expect(card).toHaveAttribute('data-cworld', '');
    }
    // One WebGL context on the page: the hero's, which the worlds borrow.
    const contexts = await page.evaluate(
      () =>
        [...document.querySelectorAll('canvas')].filter((c) => {
          try {
            return c.getContext('2d') === null;
          } catch {
            return true;
          }
        }).length
    );
    expect(contexts).toBeLessThanOrEqual(1);
  });

  test('Portals is its own page: the sidebar goes there, marked current, and a visitor is sent home', async ({
    page,
    baseURL,
  }) => {
    await loginAsSeedViewer(page, { navigateTo: null });
    await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
    await page.locator('nav a[href="/portals"]').first().click();
    await expect(page).toHaveURL(/\/portals$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Portals' })
    ).toBeVisible();
    await expect(
      page.locator('nav a[href="/portals"][aria-current="page"]').first()
    ).toBeVisible();

    await page.context().clearCookies();
    await page.goto(orgUrl(baseURL ?? '', BONES, '/portals'));
    await expect(page).not.toHaveURL(/\/portals$/);
  });

  test('Your portal is dark on its world, whatever the page’s theme', async ({
    page,
    baseURL,
  }) => {
    await loginAsSeedViewer(page, { navigateTo: null });
    await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
    const yours = page.locator('.pp').first();
    await expect(yours).toBeVisible();
    await expect(yours).toHaveAttribute('data-fade', 'dark');
    await expect(yours).toHaveAttribute('data-theme', 'dark');
    await expect(yours).toHaveAttribute('data-world', WORLD);
    await expect(yours.locator('canvas.pp__world')).toHaveCount(1);
  });
});

/**
 * You and New since, pages of their own (Codex-4mxee.10.5; prototype H
 * `view=you` and `view=new`): the sidebar's foot opens You, the bar's "N new"
 * and For you's "See all N" open New since, and a visitor reaches neither.
 */
test.describe('You and New since (Codex-4mxee.10.5)', () => {
  const BONES = 'of-blood-and-bones';
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the sidebar’s foot opens You, marked as the page you are on', async ({
    page,
    baseURL,
  }) => {
    await loginAsSeedViewer(page, { navigateTo: null });
    await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
    const foot = page.locator('.rail-foot a[href="/you"]');
    await foot.click();
    await expect(page).toHaveURL(/\/you$/);
    await expect(foot).toHaveAttribute('aria-current', 'page');
    await expect(
      page.getByRole('heading', { level: 2, name: /^Your place at / })
    ).toBeVisible();
    await expect(page.locator('[data-rung="follow"]')).toBeVisible();
    // The theme row flips the theme, and flips it back.
    const theme = () =>
      page.evaluate(() => document.documentElement.dataset.theme);
    const before = await theme();
    await page.locator('[data-row="theme"] [role="switch"]').click();
    await expect.poll(theme).not.toBe(before);
    await page.locator('[data-row="theme"] [role="switch"]').click();
    await expect.poll(theme).toBe(before);
  });

  test('New since is its own page, back to For you; the bar’s “N new” opens it', async ({
    page,
    baseURL,
  }) => {
    await loginAsSeedViewer(page, { navigateTo: null });
    await page.goto(orgUrl(baseURL ?? '', BONES, '/new'));
    await expect(
      page.getByRole('heading', { level: 1, name: /^New (since|this week)/ })
    ).toBeVisible();
    await page
      .getByRole('link', { name: 'For you', exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/$/);

    // When something came in since the last visit, the bar's count is a way
    // there, and the page lists as many as it says.
    const bar = page.locator('.action-bar a[href="/new"]');
    if (await bar.count()) {
      const count = Number.parseInt((await bar.textContent()) ?? '', 10);
      await bar.click();
      await expect(page).toHaveURL(/\/new$/);
      await expect(page.locator('.ns-page__grid > li')).toHaveCount(count);
    }
  });

  test('a visitor reaches neither page', async ({ page, baseURL }) => {
    await page.goto(orgUrl(baseURL ?? '', BONES, '/you'));
    await expect(page).not.toHaveURL(/\/you$/);
    await page.goto(orgUrl(baseURL ?? '', BONES, '/new'));
    await expect(page).not.toHaveURL(/\/new$/);
  });
});

/**
 * H's missing parts (Codex-4mxee.10.6, the gap list round G1): Your portal's
 * stages press, Your library's Finished, Continue's Undo, the immersive
 * view, the dock's dot, two taps as H does them, and H's words.
 */
test.describe('H’s missing parts (Codex-4mxee.10.6)', () => {
  const BONES = 'of-blood-and-bones';

  test.describe('at 1440', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('a stage of Your portal opens its practices under the card, each with its verb', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await answers(page);
      const card = page.locator('.pp').first();
      const stage = card.locator('button.pp__stage').first();
      await expect(stage).toHaveAttribute('aria-expanded', 'false');
      await stage.click();
      await expect(stage).toHaveAttribute('aria-expanded', 'true');
      const rows = card.locator('.pp__open .psr__row');
      await expect(rows.first()).toBeVisible();
      for (const row of await rows.all()) {
        await expect(row.locator('.psr__go')).toHaveText(
          /^(Again|Start|Read|Open)$/
        );
        await expect(row).toHaveAttribute(
          'href',
          /\/journeys\/.+\/dashboard\?at=/
        );
      }
      await stage.click();
      await expect(card.locator('.pp__open')).toBeHidden();
    });

    test('Your library has a Finished part, its count its list', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/library?part=finished'));
      await expect(
        page.getByRole('heading', { level: 1, name: 'Finished' })
      ).toBeVisible();
      const chip = page.locator('a[data-part-chip="finished"]').first();
      if ((await chip.count()) > 0) {
        const n = Number((await chip.locator('.lb-n').textContent()) ?? '0');
        await expect(
          page.locator('[data-library-part="finished"] [data-library-row]')
        ).toHaveCount(n);
      } else {
        await expect(
          page.getByText(
            'What you play to the end shows here, to come back to.'
          )
        ).toBeVisible();
      }
    });

    test('Remove from Continue says so in H’s words, and Undo puts the card back in its place', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await answers(page);
      const cards = page.locator('[data-part="continue"] .sc');
      const first = cards.first();
      await expect(first).toBeVisible();
      const title =
        (await first.locator('.sc__title').textContent())?.trim() ?? '';
      const before = await cards.locator('.sc__title').allTextContents();

      await first.getByRole('button', { name: /More for/ }).click();
      // Every card's menu is drawn (inert while shut): the open one is the
      // group named for its card.
      await page
        .getByRole('group', { name: title, exact: true })
        .getByRole('button', { name: 'Remove from Continue' })
        .click();
      const toast = page.locator('.toast', {
        hasText: `Removed ${title} from Continue. It is still in Your library.`,
      });
      await expect(toast).toBeVisible();
      await toast.getByRole('button', { name: 'Undo' }).click();

      await expect(cards.locator('.sc__title')).toHaveText(before);
      // And after a reload: the server put it back too, in its place.
      await page.reload();
      await expect(cards.locator('.sc__title')).toHaveText(before);
    });

    test('a Continue card’s whole body plays a film or recording; Picked’s verb is its own button', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await answers(page);
      const played = page.locator(
        '[data-part="continue"] .sc:is([data-kind="video"], [data-kind="audio"]) .sc__link'
      );
      for (const action of await played.all()) {
        await expect(action).toHaveJSProperty('tagName', 'BUTTON');
        await expect(action).toHaveAttribute('aria-label', /^Continue /);
      }
      // Picked's verb is never inside the card's link.
      await expect(page.locator('.fy-pick a .fy-pick__cta')).toHaveCount(0);
      // A film or recording open to you plays; one still to buy says its price.
      await expect(
        page.locator('.fy-pick button.fy-pick__cta[data-pick-verb]').first()
      ).toHaveText(/^\s*(Watch now|Listen now|Buy for £[\d.]+)\s*$/);
    });

    test('H’s words: Dark theme, Search portals, Search recordings', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/portals'));
      await expect(
        page
          .locator('.rail-foot')
          .getByRole('button', { name: /^(Dark|Light) theme$/ })
      ).toBeVisible();
      await expect(
        page
          .locator('.action-bar')
          .getByRole('button', { name: 'Search portals' })
      ).toBeVisible();
      await page.goto(orgUrl(baseURL ?? '', BONES, '/listen'));
      await expect(
        page
          .locator('.action-bar')
          .getByRole('button', { name: 'Search recordings' })
      ).toBeVisible();
    });

    test.describe('with its stream held', () => {
      // The page's policy refuses the test workers' stream host before a route sees it.
      test.use({ bypassCSP: true });

      test('a recording playing on its page offers Immersive; Escape and Back close it', async ({
        page,
        baseURL,
      }) => {
        // No stream plays here (the test workers name no reachable one), and a
        // recording that failed has no immersive view: its own stays loading.
        await page.route('**/hls/master.m3u8*', () => {});
        await loginAsSeedViewer(page, { navigateTo: null });
        await page.goto(orgUrl(baseURL ?? '', BONES, '/listen'));
        await answers(page);
        await page.locator('.sc[data-kind="audio"] .sc__link').first().click();
        await page
          .locator('.player-stage__start button, .player-stage__play')
          .first()
          .click();
        await expect(page.locator('.player-stage[data-started]')).toBeVisible();
        // Its own icon is gone inside the org: the stage's Immersive is the way in.
        await expect(
          page.getByRole('button', { name: 'Enter immersive mode' })
        ).toHaveCount(0);
        const tool = page.locator('.player-stage__tool[data-pl="immersive"]');
        await tool.click();
        const view = page.locator('dialog.immersive[open]');
        await expect(view).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(view).toHaveCount(0);

        const url = page.url();
        await tool.click();
        await expect(view).toBeVisible();
        await page.goBack();
        await expect(view).toHaveCount(0);
        await expect(page).toHaveURL(url);
      });
    });
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('the dock’s dot shows on Your library while something is saved, by its meaning', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/watch'));
      await answers(page);
      const library = page.locator('.dock a.dock__tab[href="/library"]');
      const dot = library.locator('[data-badge="saved"]');
      const hadOne = (await dot.count()) > 0;

      // Save a piece from its page; the dot follows at once, with no reload.
      await page.locator('.sc[data-kind="video"] .sc__link').first().click();
      const save = page.getByRole('button', { name: /^(Save|Saved)$/ });
      const wasSaved = (await save.getAttribute('aria-pressed')) === 'true';
      if (!wasSaved) await save.click();
      await expect(dot).toHaveCount(1);
      await expect(library).toHaveAttribute('aria-describedby', /.+/);
      if (!wasSaved) {
        await save.click();
        await expect(dot).toHaveCount(hadOne ? 1 : 0);
      }
    });
  });
});

/**
 * Your membership, the profile on You, and the failed-payment dot
 * (Codex-4mxee.10.7, home-you U1 and U2). The seeded viewer (an active
 * Standard membership on studio-alpha) and a fresh org member with none.
 * Nothing here writes Stripe or renames a seeded user: the profile and the
 * password are opened and closed, a too-short password is refused in place,
 * and the Stripe-bound reads may fail in CI (fake ids), where each part keeps
 * its box and offers Try again.
 */
test.describe
  .serial('Your membership and the profile on You (Codex-4mxee.10.7)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('You leads a member to Your membership: the plan, then Payment and Receipts', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/you'));
      await page.getByRole('link', { name: 'Your membership' }).click();
      await expect(page).toHaveURL(/\/membership$/);
      await expect(
        page.getByRole('heading', { level: 1, name: 'Your membership' })
      ).toBeVisible();
      await expect(page.locator('.mem-plan[data-standing]')).toBeVisible();
      await expect(
        page.getByRole('heading', { level: 2, name: 'Payment' })
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { level: 2, name: /^Receipts/ })
      ).toBeVisible();
      // Inside the org the dot and the lines replace HealthBanner.
      await expect(page.locator('.health-banner')).toHaveCount(0);
    });

    test('a member with nothing due has no payment dot, and For you no calm line', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/'));
      await expect(page.locator('header.fy-wel')).toBeVisible();
      await expect(page.locator('[data-badge="payment"]')).toHaveCount(0);
      await expect(page.locator('[data-pay-line]')).toHaveCount(0);
    });

    test('Switch to yearly on For you lands on Your membership with yearly chosen', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/'));
      const yearly = page
        .locator('header.fy-wel')
        .getByRole('link', { name: 'Switch to yearly' });
      test.skip(
        (await yearly.count()) === 0,
        'the seeded membership is not monthly with a yearly price'
      );
      await yearly.click();
      await expect(page).toHaveURL(/\/membership\?change=year$/);
      await expect(page.locator('.mem-opt[data-chosen]')).toBeVisible();
    });

    test('a member with no membership is offered one, and Become a member goes to pricing', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      const member = await createOrgMember({
        email: `mem-none-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'member',
        orgName: `Membership Org ${stamp}`,
        orgSlug: `membership-org-${stamp}`,
      });
      await signIn(page.context(), member.cookie);
      await page.goto(
        orgUrl(baseURL ?? '', member.organization.slug, '/membership')
      );
      await expect(
        page.getByRole('heading', { level: 1, name: 'Membership' })
      ).toBeVisible();
      await expect(page.getByText('You are not a member yet.')).toBeVisible();
    });

    test('a visitor who is not signed in is sent to pricing', async ({
      page,
      baseURL,
    }) => {
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/membership'));
      await expect(page).toHaveURL(/\/pricing/);
    });

    test('the profile opens in place with the name, and Cancel puts it back', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/you'));
      await expect(page.locator('.action-bar[data-ready]')).toBeVisible();
      await page.getByRole('button', { name: 'Edit your profile' }).click();
      const form = page.locator('form.mem-edit');
      await expect(form.getByLabel('Your name')).not.toHaveValue('');
      await form.getByRole('button', { name: 'Cancel' }).click();
      await expect(form).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Edit your profile' })
      ).toBeFocused();
    });

    test('a too-short new password is refused in place, with nothing sent', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'studio-alpha', '/you'));
      await answers(page);
      await page
        .locator('[data-row="pw"]')
        .getByRole('button', { name: 'Change' })
        .click();
      const sent: string[] = [];
      page.on('request', (r) => {
        if (r.url().includes('changeYourPassword')) sent.push(r.url());
      });
      await page.getByLabel('Your password now').fill('Test1234!');
      await page.getByLabel('A new password').fill('short');
      await page.getByRole('button', { name: 'Change password' }).click();
      await expect(
        page.getByText('A new password needs at least 8 characters.')
      ).toBeVisible();
      expect(sent).toHaveLength(0);
    });
  });

test.describe
  .serial('The org footer, both ways (Codex-4mxee.10.9)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('inside the org there is no footer, as H', async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'of-blood-and-bones', '/you'));
      await expect(page.locator('[data-frame="inside"]')).toBeVisible();
      await expect(page.locator('footer.org-footer')).toHaveCount(0);
    });

    test('a visitor keeps the footer on the org’s other pages', async ({
      page,
      baseURL,
    }) => {
      // `/` is the Front, which brings its own (Codex-4mxee.12.1).
      await page.goto(orgUrl(baseURL ?? '', 'of-blood-and-bones', '/explore'));
      const footer = page.locator('footer.org-footer');
      await expect(footer).toBeVisible();
      await expect(footer.getByRole('link', { name: 'Terms' })).toBeVisible();
    });
  });

/**
 * Sign-out clears the org's origin (Codex-4mxee.10.9). localStorage is kept
 * per origin: the sign-out control clears it before the page goes, and the
 * space's own sign-in, where it lands, clears it once more. Read back on a
 * static file of the org origin, so no page code is running by then.
 */
test.describe
  .serial('Sign-out clears the org origin (Codex-4mxee.10.9)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    /**
     * What is the person's on an origin: `USER_SCOPED_LOCAL_KEYS`
     * (`$lib/client/user-scoped-state`, which can't be read from here) and
     * whose it is.
     */
    const PERSON_KEYS = [
      'codex-org-activity',
      'codex-recent-searches',
      'codex-search-recent',
      'codex-sidebar-groups',
      'codex-org-standing',
      'codex-library',
      'codex-subscription',
      'codex-org-course-plans',
      'codex-playback-progress',
      'codex-dismissals',
      'codex-following',
      'codex-saved',
      'codex-versions',
      'codex-state-owner',
    ];
    const held = (page: Page) =>
      page.evaluate(
        (keys) => keys.filter((key) => localStorage.getItem(key) !== null),
        PERSON_KEYS
      );

    test("signing out inside the org leaves none of the person's keys on its origin", async ({
      page,
      baseURL,
    }) => {
      await loginAsSeedViewer(page, { navigateTo: null });
      await page.goto(orgUrl(baseURL ?? '', 'of-blood-and-bones', '/you'));
      await expect(page.locator('[data-frame="inside"]')).toBeVisible();
      // The frame's sets bring the person's standing, kept on this origin.
      await expect.poll(() => held(page)).toContain('codex-org-standing');

      const token =
        (await page.context().cookies()).find(
          (cookie) => cookie.name === 'codex-session'
        )?.value ?? '';
      const alive = async () => {
        const res = await page.request.get(
          `${workerUrl('AUTH')}/api/auth/get-session`,
          { headers: { cookie: `better-auth.session_token=${token}` } }
        );
        return !!((await res.json()) as { user?: unknown } | null)?.user;
      };
      expect(await alive(), 'signed in, so there is a session to end').toBe(
        true
      );

      await page.locator('[data-row="signout"] button').click();
      // MARROW's own sign-in, not the platform's.
      await expect(page).toHaveURL(
        orgUrl(baseURL ?? '', 'of-blood-and-bones', '/login?logout=1')
      );
      await expect(page.getByTestId('login-form')).toBeVisible();
      // Ended on the server too: the token left behind opens nothing.
      expect(await alive()).toBe(false);

      await page.goto(
        orgUrl(baseURL ?? '', 'of-blood-and-bones', '/robots.txt')
      );
      expect(await held(page)).toEqual([]);
    });
  });

/**
 * The Front (Codex-4mxee.12.1, 12.2; prototype H round F1): the page that
 * sells the org, at its own address, for a visitor and for someone signed in
 * who does not follow it. Its own bar and footer, no frame, one world; the
 * head shares the org; a free piece plays its preview; the ask follows you
 * down; signed in, the ask follows the org and the page becomes For you.
 * Each case waits for the Front's client-only `data-ready` mark.
 */
test.describe
  .serial('The Front (Codex-4mxee.12.1)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    const BONES = 'of-blood-and-bones';
    const front = (page: Page) => page.locator('.fr[data-ready]');

    test('a visitor gets the Front: its own bar and footer, no frame, one world', async ({
      page,
      baseURL,
    }) => {
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await expect(front(page)).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(
        page.getByRole('navigation', { name: 'Organization navigation' })
      ).toHaveCount(0);
      await expect(page.locator('footer.org-footer')).toHaveCount(0);
      await expect(
        page.locator('.fr-foot').getByRole('link', { name: 'Terms' })
      ).toBeVisible();
      // One WebGL context: no shader hero under the Front.
      await expect(page.locator('.shader-hero--fullpage')).toHaveCount(0);
      await expect(page.locator('.fr-top .fr-ask')).toHaveAttribute(
        'href',
        /^\/register\?redirect=/
      );
    });

    test('every section shows once it is scrolled to, the ones that load late too', async ({
      page,
      baseURL,
    }) => {
      // Sections start at opacity 0, which `toBeVisible` calls visible: what
      // is measured is the opacity itself.
      const shows = async (sections: string, faint: string) => {
        for (const section of await page.locator(sections).all()) {
          await section.evaluate((el) =>
            el.scrollIntoView({ block: 'center', behavior: 'instant' })
          );
          await expect
            .poll(() =>
              section.evaluate(
                (el, inner) =>
                  Math.min(
                    ...[el, ...el.querySelectorAll(inner)].map(
                      (e) => +getComputedStyle(e).opacity
                    )
                  ),
                faint
              )
            )
            .toBe(1);
        }
      };
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await expect(page.locator('.fr[data-ready][data-rise]')).toBeVisible();
      for (const late of ['inside', 'who']) {
        await expect(
          page.locator(`.fr-sec[data-block="${late}"] h2`)
        ).toBeAttached();
      }
      await shows('.fr-sec', '.fr-head, .fr-head ~ *');

      await page.goto(orgUrl(baseURL ?? '', BONES, '/pricing'));
      await expect(page.locator('section.preview[data-reveal]')).toBeAttached();
      await expect(page.locator('section.portals[data-reveal]')).toBeAttached();
      await shows('[data-reveal]', 'h2');
    });

    test('the head shares the org, its site and its portals in pounds', async ({
      page,
      baseURL,
    }) => {
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      const graphs = await page
        .locator('script[type="application/ld+json"]')
        .allTextContents();
      const ld = graphs
        .map((text) => JSON.parse(text) as { '@graph'?: { '@type': string }[] })
        .find((data) => data['@graph']);
      const types = (ld?.['@graph'] ?? []).map((node) => node['@type']);
      expect(types).toEqual(
        expect.arrayContaining(['Organization', 'WebSite', 'Course'])
      );
      await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        /\/$/
      );
    });

    test('a free piece plays its 30-second preview', async ({
      page,
      baseURL,
    }) => {
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await expect(front(page)).toBeVisible();
      await page.locator('[data-block="taste"] [data-play-id]').first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
    });

    test('the ask follows you down, and stands aside for the close', async ({
      page,
      baseURL,
    }) => {
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await expect(front(page)).toBeVisible();
      const pin = page.locator('.fr-pin');
      await expect(pin).toBeHidden();
      // Down past the first ask, with the closing one still off the screen
      // (the offer, on a tall screen, already shares it).
      await page.locator('[data-block="taste"]').scrollIntoViewIfNeeded();
      await page.locator('.fr-top .fr-ask').evaluate((ask) =>
        window.scrollBy({
          top: ask.getBoundingClientRect().bottom + 200,
          behavior: 'instant',
        })
      );
      await expect(pin).toBeVisible();
      await page.locator('#close').scrollIntoViewIfNeeded();
      await expect(pin).toBeHidden();
    });

    test('under reduced motion the world is never started, and nothing rises', async ({
      page,
      baseURL,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await expect(front(page)).toBeVisible();
      await page.waitForTimeout(2500);
      await expect(
        page.locator('canvas[data-fr-world][data-fr-drawn]')
      ).toHaveCount(0);
      await expect(page.locator('.fr[data-rise]')).toHaveCount(0);
    });

    test('signed in but not following: Follow for free, and following brings For you', async ({
      page,
      baseURL,
      createOrgMember,
    }) => {
      const stamp = Date.now();
      // Someone with an org of their own, who does not follow this one.
      const other = await createOrgMember({
        email: `front-signed-${stamp}@test.com`,
        password: 'Test123!@#',
        orgRole: 'owner',
        orgName: `Front Signed ${stamp}`,
        orgSlug: `front-signed-${stamp}`,
      });
      await signIn(page.context(), other.cookie);
      await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
      await expect(
        page.locator('.fr[data-ready][data-me="signed"]')
      ).toBeVisible();
      const ask = page.locator('.fr-top .fr-ask');
      await expect(ask.locator('[data-for="signed"]')).toBeVisible();
      await expect(ask.locator('[data-for="signed"]')).toHaveText(
        'Follow for free'
      );
      await ask.click();
      await expect(page.locator('[data-frame="inside"]')).toBeVisible();
      await expect(page.locator('.fr')).toHaveCount(0);
    });

    // Codex-4mxee.13.4: a copy is kept only where a purge reaches it, so in
    // the test environment every visit is drawn, and every response a browser
    // gets is private, the copy's own address included.
    test('a visitor is sent the Front private, and nothing is kept here', async ({
      page,
      baseURL,
    }) => {
      const first = await page.request.get(orgUrl(baseURL ?? '', BONES, '/'));
      const again = await page.request.get(orgUrl(baseURL ?? '', BONES, '/'));
      for (const res of [first, again]) {
        expect(res.status()).toBe(200);
        expect(res.headers()['cache-control']).toBe('private, no-cache');
        expect(res.headers()['x-front-build']).toBeUndefined();
      }
      expect(again.headers()['x-request-id']).not.toBe(
        first.headers()['x-request-id']
      );
      const copy = await page.request.get(
        orgUrl(baseURL ?? '', BONES, '/__front-copy')
      );
      expect(copy.status()).toBe(404);
    });

    test("the Front's page data stays under its budget", async ({
      page,
      baseURL,
    }) => {
      const budgets = JSON.parse(
        readFileSync(
          join(
            dirname(fileURLToPath(import.meta.url)),
            '../../src/lib/perf/budgets.json'
          ),
          'utf8'
        )
      ) as BudgetsFile;
      const limit = budgetOf(budgets, 'front.pageDataKb')?.limit ?? 0;
      // The whole route's data, then the Front's share of it: the page's own
      // node and the chunks it streams. `?x-sveltekit-invalidated=01` returned
      // the org layout's node alone (the page came back as `skip`), so this
      // gate measured the layout and never saw the Front's data.
      const res = await page.request.get(
        orgUrl(baseURL ?? '', BONES, '/__data.json')
      );
      expect(res.ok()).toBe(true);
      const body = await res.text();
      // The seed gives each of its portals an engraved cover, so they are
      // weighed: without them this passed a page that broke its budget.
      expect(new Set(body.match(/"ink1-[0-9a-f]{8}"/g)).size).toBeGreaterThan(
        3
      );
      const kb = pageDataBytes(body) / 1024;
      expect(kb).toBeLessThanOrEqual(limit);
    });
  });

test.describe
  .serial('The inside of a portal (Codex-4mxee.11)', () => {
    const BONES = 'of-blood-and-bones';
    /** Client-only: the inside sets it on mount (visible is not hydrated). */
    const insideReady = (page: Page) =>
      page.waitForSelector('html[data-ins-open] #ins #insTitle');

    test.describe('at 1440', () => {
      test.use({ viewport: { width: 1440, height: 900 } });

      test('Start practice on Your portal opens the inside at that practice, and it plays there', async ({
        page,
        baseURL,
      }) => {
        await loginAsSeedViewer(page, { navigateTo: null });
        await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
        await answers(page);
        const card = page.locator('.pp').first();
        const named = (
          (await card.locator('.pp__next-title').textContent()) ?? ''
        ).trim();
        await card.locator('.pp__go').click();
        await expect(page).toHaveURL(/\/journeys\/.+\/dashboard\?at=/);
        await insideReady(page);
        await expect(page.locator('#ins')).toHaveAttribute(
          'data-view',
          'practice'
        );
        await expect(page.locator('#insTitle')).toHaveText(named);
        // A film or recording plays in the page; a reading shows its words.
        await expect(
          page.locator('#insMain .player-stage, #insMain .ins-read').first()
        ).toBeVisible();
        // (The world behind it, and what it costs, is the lane's probe: CI's
        // headless browser may have no GPU to draw it with.)
      });

      test('the sidebar’s Your portals opens it where you are; Back returns, and Escape is Back', async ({
        page,
        baseURL,
      }) => {
        await loginAsSeedViewer(page, { navigateTo: null });
        await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
        await insideSidebar(page).waitFor();
        await page.locator('.rail-portal').first().click();
        await expect(page).toHaveURL(/\/journeys\/.+\/dashboard$/);
        await insideReady(page);
        // The path on the left: the portal's home with how far you are (and
        // the time to go, where its practices have a length), then its stages
        // as folds.
        const side = page.locator('#insSide');
        await expect(side.locator('.ins-home .ins-home__prog')).toHaveText(
          /\d+ of \d+ practices/
        );
        await expect(side.locator('.ins-stg details').first()).toBeAttached();
        await side.locator('[data-ins="back"]').click();
        await expect(page).toHaveURL(orgUrl(baseURL ?? '', BONES, '/'));

        await page.locator('.rail-portal').first().click();
        await insideReady(page);
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(orgUrl(baseURL ?? '', BONES, '/'));
      });

      test('a stage folds open and shut, and a move along the path takes no step in history', async ({
        page,
        baseURL,
      }) => {
        await loginAsSeedViewer(page, { navigateTo: null });
        await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
        await page.locator('.rail-portal').first().click();
        await insideReady(page);
        const folds = page.locator('#insSide details');
        const closed = page.locator('#insSide details:not([open])');
        if ((await closed.count()) > 0) {
          const stage = await closed.first().getAttribute('data-stage');
          const fold = page.locator(`#insSide details[data-stage="${stage}"]`);
          await fold.locator('summary').click();
          await expect(fold).toHaveAttribute('open', '');
          await fold.locator('summary').click();
          await expect(fold).not.toHaveAttribute('open', '');
        }
        expect(await folds.count()).toBeGreaterThan(0);

        const steps = await page.evaluate(() => history.length);
        await page.locator('#insSide [data-ins="home"]').click();
        await expect(page).toHaveURL(/\/dashboard\?at=home$/);
        await expect(page.locator('#ins')).toHaveAttribute('data-view', 'home');
        await page.locator('#insSide .ins-row').first().click();
        await expect(page).toHaveURL(/\/dashboard\?at=/);
        await expect(page.locator('#ins')).toHaveAttribute(
          'data-view',
          'practice'
        );
        expect(await page.evaluate(() => history.length)).toBe(steps);
      });

      test('Mark as done is on your next practice only, and Undo takes it back', async ({
        page,
        baseURL,
      }) => {
        await loginAsSeedViewer(page, { navigateTo: null });
        await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
        await page.locator('.pp .pp__go').first().click();
        await insideReady(page);
        const mark = page.locator('#insMain [data-ins^="done:"]');
        await expect(mark).toHaveCount(1);
        // (a reading's is pressed once its words have loaded)
        await expect(mark).toBeEnabled();
        await mark.click();
        await expect(page.locator('#insMain .ins-said')).toContainText('Done:');
        await page.locator('#insMain [data-ins="undo"]').click();
        await expect(page.locator('#insMain .ins-said')).toHaveCount(0);
        await expect(mark).toHaveCount(1);
        // Undone, nothing is written: the page is left as it was.

        const other = page.locator(
          '#insSide .ins-row:is([data-s="done"], [data-s="later"])'
        );
        if ((await other.count()) > 0) {
          await other.first().click();
          await expect(
            page.locator('#insMain [data-ins^="done:"]')
          ).toHaveCount(0);
        }
      });

      test('the old practice address leads to the inside at that practice', async ({
        page,
        baseURL,
      }) => {
        await loginAsSeedViewer(page, { navigateTo: null });
        await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
        await page.locator('.rail-portal').first().click();
        await insideReady(page);
        const row = page.locator('#insSide .ins-row').first();
        const href = (await row.getAttribute('href')) ?? '';
        const at = new URL(href, page.url()).searchParams.get('at') ?? '';
        const course = new URL(page.url()).pathname.split('/')[2];
        expect(at).not.toBe('');
        await page.goto(
          orgUrl(baseURL ?? '', BONES, `/journeys/${course}/practice/${at}`)
        );
        await expect(page).toHaveURL(
          new RegExp(`/journeys/${course}/dashboard\\?at=${at}$`)
        );
        await insideReady(page);
        await expect(page.locator('#ins')).toHaveAttribute(
          'data-view',
          'practice'
        );
      });

      test('signed out, the inside’s address leads to the portal’s sales page', async ({
        page,
        baseURL,
      }) => {
        await page.goto(
          orgUrl(baseURL ?? '', BONES, '/journeys/bone-deep/dashboard')
        );
        await expect(page).toHaveURL(/\/journeys\/bone-deep$/);
        await expect(page.locator('#ins')).toHaveCount(0);
      });
    });

    test.describe('on a phone', () => {
      test.use({ viewport: { width: 390, height: 844 } });

      test('the path is a drawer from the left: its close and Escape put it away, focus back on the bar', async ({
        page,
        baseURL,
      }) => {
        await loginAsSeedViewer(page, { navigateTo: null });
        await page.goto(orgUrl(baseURL ?? '', BONES, '/'));
        await page.locator('.pp .pp__go').first().click();
        await insideReady(page);
        const ins = page.locator('#ins');
        const bar = page.locator('.ins-where');
        await expect(ins).not.toHaveAttribute('data-side-open', '');
        await bar.click();
        await expect(ins).toHaveAttribute('data-side-open', '');
        await expect(bar).toHaveAttribute('aria-expanded', 'true');
        await page.locator('#insSide [data-ins="shut"]').click();
        await expect(ins).not.toHaveAttribute('data-side-open', '');
        await expect(bar).toBeFocused();

        await bar.click();
        await page.keyboard.press('Escape');
        await expect(ins).not.toHaveAttribute('data-side-open', '');
        await expect(page).toHaveURL(/\/dashboard/);
        await expect(bar).toBeFocused();
      });
    });
  });
