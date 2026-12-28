/**
 * @codex/worker-utils
 *
 * Shared utilities and factories for Cloudflare Workers.
 * Reduces boilerplate and ensures consistency across all API workers.
 */

// Authentication middleware
export {
  createSessionMiddleware,
  type SessionMiddlewareOptions,
} from './auth-middleware';
// Body parsing middleware
export { createBodyParsingMiddleware } from './body-parsing-middleware';
// Cache-fanout helpers (R14: cache helpers belong in @codex/cache OR
// @codex/worker-utils — DB-touching ones live here so @codex/cache stays
// thin/standalone). The membership fan-out is shared by organization-api and
// admin-api (Codex-2hxff.44).
export {
  bumpOrgContentVersion,
  bumpOrgJourneysVersion,
  type CourseOfferCacheArgs,
  courseOfferCache,
  dispatchOrgPublicInvalidation,
  dispatchOrgSlugInvalidation,
  type InvalidateOrgSlugCacheArgs,
  invalidateMemberCaches,
  invalidateMembershipCache,
  invalidateOrgContentCaches,
  invalidateOrgSlugCache,
  type MemberCacheCtx,
} from './cache-fanout';
// A space that is gone, out of every cache
export { forgetClosedSpace } from './closed-space';
// Publish when ready (Codex-a6ofh.2.8): media-api tells content-api a file changed
export {
  CONTENT_MEDIA_READY_ROUTE,
  WorkerContentReadyNotifier,
} from './content-ready';
// Email sending helper (worker-to-worker)
export {
  type EmailSendResult,
  type SendEmailToWorkerParams,
  sendEmailToWorker,
  sendEmailToWorkerAwaited,
} from './email/send-email';
// Environment validation
export {
  createEnvValidationMiddleware,
  type EnvValidationConfig,
} from './env-validation';
// The Front's kept copy, the write side (Codex-4mxee.13.2): organization-api
// purges, every other worker asks it over the worker HMAC.
export {
  FRONT_PURGE_AGAIN_MS,
  FRONT_PURGE_LATER_MAX_URLS,
  FRONT_PURGE_LATER_PATH,
  FRONT_PURGE_ROUTE,
  frontCopyUrl,
  frontPurgePath,
  type HeldFrontPurge,
  isHeldFrontPurge,
  purgeFrontAgain,
  purgeOrgFront,
  requestFrontPurge,
} from './front-copy';
// Health check utilities
export {
  type HealthCheckResult,
  standardDatabaseCheck,
} from './health-checks';
// Live media status (Codex-l2c48.9): reaching media-api's MediaStatusObject.
export {
  DurableObjectMediaStatusFeed,
  deliverMediaStatusEvent,
  MEDIA_STATUS_CONNECT_HEADERS,
  MEDIA_STATUS_INTERNAL_ROUTE,
  MEDIA_STATUS_OBJECT_PATHS,
  MEDIA_STATUS_SHARD_COUNT,
  mediaStatusShardOf,
  statusObjectFor,
  WorkerMediaStatusPublisher,
} from './media-status';
// Middleware factories
export {
  createAuthMiddleware,
  createCorsMiddleware,
  createErrorHandler,
  createErrorResponse,
  createHealthCheckHandler,
  createKvCheck,
  createNotFoundHandler,
  createObservabilityErrorHandler,
  createObservabilityMiddleware,
  createR2Check,
  createRequestTrackingMiddleware,
  createSecurityHeadersMiddleware,
  createSecurityHeadersWrapper,
  ERROR_CODES,
  isAllowedOrigin,
  type MiddlewareConfig,
  sequence,
} from './middleware';
// Middleware chain utilities
export {
  type ApplyMiddlewareChainOptions,
  applyMiddlewareChain,
  createMiddlewareChainBuilder,
  createStandardMiddlewareChain,
  type MiddlewareChainOptions,
} from './middleware-chain';
// A person's own standing at one org, cached (Codex-4mxee.10.18 step 12).
export {
  bumpPersonStanding,
  PERSON_STANDING_TTL_S,
  type PersonStandingContext,
  readActiveMembership,
  readFollowing,
  writeCreatorMembership,
} from './person-standing';
// Procedure pattern (tRPC-style)
export {
  type AuthLevel,
  type BinaryFileConfig,
  type BinaryUploadContext,
  type BinaryUploadProcedureConfig,
  binaryUploadProcedure,
  type CachedReadContext,
  // Required sink for the org caches' write-through. A direct caller of
  // checkOrganizationMembership / extractOrganizationFromSubdomain needs this
  // type to thread `ctx.cacheWrite` through its own helper signatures.
  type CacheWrite,
  cachedRead,
  // checkOrganizationMembership is re-exported for convenience.
  // Workers that don't use it will tree-shake it out during bundling.
  checkOrganizationMembership,
  createServiceRegistry,
  enforceIPWhitelist,
  enforcePolicyInline,
  type FileFieldConfig,
  FileResult,
  type FileSchema,
  // Helper utilities (for advanced use cases)
  generateRequestId,
  getClientIP,
  type InferFiles,
  type InferInput,
  type InputSchema,
  invalidateOrgSlugCacheEntry,
  type MultipartProcedureConfig,
  type MultipartProcedureContext,
  membershipCacheKey,
  multipartProcedure,
  type OrganizationMembership,
  orgSlugCacheKey,
  PaginatedResult,
  type ProcedureConfig,
  type ProcedureContext,
  type ProcedureHandler,
  type ProcedurePolicy,
  procedure,
  type ServiceRegistry,
  type ServiceRegistryResult,
  type SessionForAuth,
  type UserForAuth,
  type ValidatedBinaryFile,
  type ValidatedFile,
  validateInput,
} from './procedure';
// Test utilities (for integration tests only)
export {
  cleanupTestUser,
  createAuthenticatedRequest,
  createTestUser,
  type TestUser,
} from './test-utils';
// Shared types
export type {
  ErrorResponse,
  HealthCheckResponse,
} from './types';
// Webhook + cron composition root (Codex-2hxff.54): the same service registry
// procedure() builds, for code that runs outside it.
export {
  createWebhookServices,
  type WebhookServices,
} from './webhook-services';
// Worker factory
export {
  type CORSConfig,
  createWorker,
  type HealthCheckOptions,
  type WorkerConfig,
} from './worker-factory';
