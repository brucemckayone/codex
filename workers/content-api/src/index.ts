/**
 * Content API Worker
 *
 * Cloudflare Worker providing RESTful API endpoints for content management.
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
 * - @codex/content services for business logic
 * - @codex/database for data persistence (HTTP client)
 * - @codex/validation for request validation
 * - @codex/security for authentication middleware
 * - @codex/worker-utils for standardized worker setup
 *
 * Routes:
 * - /health - Health check endpoint (public)
 * - /api/content - Content management endpoints
 * - /api/media - Media item endpoints
 * - /api/access - Content access and playback endpoints
 * - /api/studio/portals - The portal maker
 */

import {
  createEnvValidationMiddleware,
  createKvCheck,
  createR2Check,
  createWorker,
  standardDatabaseCheck,
} from '@codex/worker-utils';
// Import route modules
import categoriesRoutes from './routes/categories';
import contentRoutes from './routes/content';
import contentAccessRoutes from './routes/content-access';
import internalRoutes from './routes/internal';
import journeyInsightsRoutes from './routes/journey-insights';
import journeysRoutes from './routes/journeys';
import mediaRoutes from './routes/media';
import portalMakerRoutes from './routes/portal-maker';
import publicRoutes from './routes/public';

// ============================================================================
// Application Setup
// ============================================================================

const app = createWorker({
  serviceName: 'content-api',
  version: '1.0.0',
  enableRequestTracking: true, // UUID request IDs, IP tracking, user agent
  enableCors: true,
  enableSecurityHeaders: true,
  enableGlobalAuth: false, // Using route-level procedure() instead
  healthCheck: {
    checkDatabase: standardDatabaseCheck,
    // RATE_LIMIT_KV is gone: rate-limit counters moved off KV (Codex-kgrdp.17).
    checkKV: createKvCheck(['AUTH_SESSION_KV']),
    checkR2: createR2Check(['MEDIA_BUCKET']),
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
    required: [
      'DATABASE_URL',
      'R2_ACCOUNT_ID',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET_MEDIA',
    ],
    // WORKER_SHARED_SECRET signs the media-api hop and checks the internal
    // routes (procedure() refuses a worker call without it).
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
app.route('/api/content/public', publicRoutes);
app.route('/api/content', contentRoutes);
app.route('/api/categories', categoriesRoutes);
app.route('/api/media', mediaRoutes);
app.route('/api/access', contentAccessRoutes);
// Studio insights mounts BEFORE the member-surface journeys (more-specific
// prefix first — mirrors `/api/content/public` before `/api/content`).
app.route('/api/journeys/insights', journeyInsightsRoutes);
app.route('/api/journeys', journeysRoutes);
app.route('/api/studio/portals', portalMakerRoutes);

// Worker-to-worker (HMAC): media-api tells content-api a file changed
// (Codex-a6ofh.2.8).
app.route('/', internalRoutes);

// ============================================================================
// Export
// ============================================================================

export default app;
