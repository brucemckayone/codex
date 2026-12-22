import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';
import { E2E_BASE_URL, E2E_HOSTNAME, E2E_PORT } from './e2e/helpers/origin';

// Load environment variables for E2E tests
// .env.test is at the monorepo root, not in apps/web
// Use import.meta.url since this is an ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env.test') });

/**
 * See https://playwright.dev/docs/test-configuration
 *
 * Test directories are intentionally scoped to avoid loading vitest config:
 * - e2e/ - End-to-end tests against the app
 * - tests/a11y/ - Accessibility tests against Storybook
 * - tests/visual/ - Visual regression tests
 */
export default defineConfig({
  // Prime the seeded-creator session cache once per run (Codex-ty7ly): the
  // rate-limited /api/auth/sign-in/email path must be charged at most once,
  // no matter how many specs, retries, or workers need those cookies. Runs
  // after webServers are up, before workers start. See e2e/global-setup.ts.
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  // CI: 2 workers (raised from 1). WP-4 of beads epic Codex-498na — the
  // shared seeded helper (loginAsSeedViewer + fast-signin) and the
  // globalSetup-primed seeded-creator cache (captureSeededCreatorCookies,
  // Codex-ty7ly) keep the auth-worker rate-limit budget unspent at this
  // parallelism. The limiter keys on the CREDENTIAL, so a synthetic
  // CF-Connecting-IP alone no longer protects a repeated seeded sign-in —
  // the cache does.
  //
  // Memory [feedback_e2e_vitest_forks_neon_contention] caps at 2 — going
  // beyond 2 hits Neon ephemeral-branch contention (3+ parallel writers
  // race on the same DB). Cap stays at 2.
  //
  // The cap applies LOCALLY too: local dev defaulted to `undefined` (= one
  // worker per CPU core, i.e. 8 on a typical dev box), which is 4x over the
  // documented ceiling. The data-heavy two-actor agreements specs
  // (createOwnerAndCreator → org-members + agreements APIs already 3-5s
  // serially against the shared local Neon branch) then race: the owner's
  // revenue-share page renders fine but the org-members list returns
  // empty/stale ("No team creators yet"), so the creator `article` card
  // never appears and the spec times out. Proven by a parallelism sweep on
  // this branch: workers=1 → 6 passed, workers=2 → 6 passed, workers=8
  // (old local default) → 4 failed + 2 flaky. Cap both CI and local at 2.
  //
  // Gate criteria for keeping workers=2: ≥99% pass rate across 3 consecutive
  // green CI runs. Rollback: flip back to 1 if a new flake cluster emerges.
  workers: 2,
  // CI: `line` prints each test as it finishes (the E2E step streams turbo's
  // output), so a hung run shows where it stopped. `html` alone is written at
  // the end, which left a 115-minute hang with no output at all (Codex-j7x4u).
  reporter: process.env.CI ? [['line'], ['html']] : 'list',
  // A whole-run bound: the suite takes 26 min on a quick runner and 44 on a
  // slow one. Hitting this FAILS the run rather than leaving the job to be
  // cancelled (its own limit is 90), so failure() steps (worker logs, the
  // html report) still upload (Codex-j7x4u).
  globalTimeout: process.env.CI ? 60 * 60 * 1000 : 0,
  // Authenticated tests create real users via DB (register→verify→session) which takes
  // 5-25s under parallel load (Neon DB latency). 90s accommodates auth + page load.
  timeout: 90000,
  // How long an assertion may take to come true: a ceiling, never a wait. A
  // runner can be half the speed of the last one (every request 1.8x slower,
  // 2026-12-22: a library read p50 4.0 s, p90 6.2 s), and the default 5 s then
  // fails pages that are right a moment later. Speed is judged by
  // `src/lib/perf/budgets.json` and `check:weight`, not by this.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  use: {
    trace: 'on-first-retry',
    // Most assertions need to wait for async operations to settle
    actionTimeout: 15000,
  },

  projects: [
    // E2E tests against the main app
    {
      name: 'e2e',
      testDir: './e2e',
      testMatch: /.*\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: E2E_BASE_URL,
      },
    },
    // Accessibility tests against Storybook
    {
      name: 'a11y',
      testDir: './tests/a11y',
      testMatch: /.*\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:6006',
      },
    },
    // Visual regression tests
    {
      name: 'visual',
      testDir: './tests/visual',
      testMatch: /.*\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: E2E_BASE_URL,
      },
    },
  ],

  // Start dev servers automatically for local e2e tests
  // In CI, PLAYWRIGHT_BASE_URL is set and this is skipped
  // We start SvelteKit dev server, Auth Worker, Identity-API Worker, Ecom-API Worker, and Content-API Worker
  webServer: process.env.CI
    ? undefined
    : [
        {
          // The web app at E2E_BASE_URL (e2e/helpers/origin.ts). One already
          // serving there is reused, so a run against another worktree's dev
          // server never starts a second one in this tree.
          command: `pnpm dev --port ${E2E_PORT} --host ${E2E_HOSTNAME} --strictPort`,
          url: E2E_BASE_URL,
          timeout: 180000, // 3 minutes - SvelteKit can take time to start
          reuseExistingServer: true,
        },
        {
          command:
            'cd ../../workers/auth && npx wrangler dev --env test --port 42069',
          url: 'http://localhost:42069/health', // Use health endpoint for ready detection
          timeout: 90000, // 90 seconds - Workers start faster
          reuseExistingServer: true,
        },
        {
          command:
            'cd ../../workers/identity-api && npx wrangler dev --env test --port 42074',
          url: 'http://localhost:42074/health', // Use health endpoint for ready detection
          timeout: 90000, // 90 seconds - Workers start faster
          reuseExistingServer: true,
        },
        {
          command:
            'cd ../../workers/ecom-api && npx wrangler dev --env test --port 42072',
          url: 'http://localhost:42072/health', // Use health endpoint for ready detection
          timeout: 90000, // 90 seconds - Workers start faster
          reuseExistingServer: true,
        },
        {
          command:
            'cd ../../workers/content-api && npx wrangler dev --env test --port 4001',
          url: 'http://localhost:4001/health', // Use health endpoint for ready detection
          timeout: 90000, // 90 seconds - Workers start faster
          reuseExistingServer: true,
        },
        {
          command:
            'cd ../../workers/organization-api && npx wrangler dev --env test --port 42071',
          url: 'http://localhost:42071/health',
          timeout: 90000,
          reuseExistingServer: true,
        },
        {
          command:
            'cd ../../workers/media-api && npx wrangler dev --env test --port 4002',
          url: 'http://localhost:4002/health',
          timeout: 90000,
          reuseExistingServer: true,
        },
      ],
});
