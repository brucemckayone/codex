/**
 * Organization API Worker
 *
 * Cloudflare Worker providing RESTful API endpoints for organization management.
 *
 * Security Features:
 * - Session-based authentication on all routes (via @codex/security)
 * - Rate limiting via KV namespace
 * - Security headers (CSP, XFO, etc.)
 * - Input validation with Zod schemas
 * - Error sanitization (no internal details exposed)
 *
 * Architecture:
 * - Hono framework for routing and middleware
 * - @codex/identity services for business logic
 * - @codex/database for data persistence (HTTP client)
 * - @codex/validation for request validation
 * - @codex/security for authentication middleware
 * - @codex/worker-utils for standardized worker setup
 *
 * Routes:
 * - /health - Health check endpoint (public)
 * - /api/organizations - Organization management endpoints
 */

import {
  createEnvValidationMiddleware,
  createKvCheck,
  createWorker,
  standardDatabaseCheck,
} from '@codex/worker-utils';

// Import route modules
import devRoutes from './routes/dev';
import followerRoutes from './routes/followers';
import internalRoutes from './routes/internal';
import memberRoutes from './routes/members';
import organizationRoutes from './routes/organizations';
import ownershipRoutes from './routes/ownership';
import settingsRoutes from './routes/settings';
import tierRoutes from './routes/tiers';

// ============================================================================
// Application Setup
// ============================================================================

const app = createWorker({
  serviceName: 'organization-api',
  version: '1.0.0',
  enableRequestTracking: true, // UUID request IDs, IP tracking, user agent
  enableCors: true,
  enableSecurityHeaders: true,
  enableGlobalAuth: false, // Using route-level procedure() instead
  healthCheck: {
    checkDatabase: standardDatabaseCheck,
    // RATE_LIMIT_KV is gone: rate-limit counters moved off KV (Codex-kgrdp.17).
    checkKV: createKvCheck(['AUTH_SESSION_KV']),
  },
});

/**
 * Environment validation
 * Validates required environment variables on first request
 * Runs once per worker instance (not per request)
 */
app.use(
  '*',
  createEnvValidationMiddleware({
    required: ['DATABASE_URL'],
    // WORKER_SHARED_SECRET checks the internal routes (procedure() refuses a
    // worker call without it).
    optional: ['ENVIRONMENT', 'WEB_APP_URL', 'API_URL', 'WORKER_SHARED_SECRET'],
  })
);

// ============================================================================
// Rate Limiting
// ============================================================================

// Note: Rate limiting is now applied at the route level via procedure()
// Each route declares its own rate limit preset (api, auth, etc.)

// ============================================================================
// API Routes
// ============================================================================

/**
 * Mount API routes
 * All routes inherit authentication from createWorker middleware
 */
app.route('/api/organizations', organizationRoutes);

// Mount member routes under /api/organizations/:id/members
app.route('/api/organizations/:id/members', memberRoutes);

// Mount ownership routes under /api/organizations/:id/ownership (Codex-2hxff.2)
app.route('/api/organizations/:id/ownership', ownershipRoutes);

// Mount settings routes under /api/organizations/:id/settings
// Settings are nested under organization to scope them properly
app.route('/api/organizations/:id/settings', settingsRoutes);

// Mount tier routes under /api/organizations/:id/tiers
// Subscription tier management for org owners
app.route('/api/organizations/:id/tiers', tierRoutes);

// Mount follower routes under /api/organizations/:id/followers
// Free audience relationships (follow/unfollow, follower count)
app.route('/api/organizations/:id/followers', followerRoutes);

// Worker-to-worker routes, behind the worker HMAC: the Front copy's purge
// (Codex-4mxee.13.2). The route carries its own full path.
app.route('/', internalRoutes);

// Dev-only: KV flush utility for seed scripts. Each handler self-gates on
// ENVIRONMENT === 'development' and returns 404 otherwise, so this mount
// is inert in production builds.
app.route('/__dev__', devRoutes);

// ============================================================================
// Export
// ============================================================================

// The second purge of an org's kept Front (Codex-4mxee.13): a Durable Object
// whose class must be a named export of the entrypoint, or its binding fails
// at deploy.
export { FrontPurgeLater } from './front-purge-later';

export default app;
