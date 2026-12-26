// Validation schemas entry point
// Exports all Zod schemas for use across the application

// FIRST: the CSP-safe setting, before any schema below is built.
import './zod-config';

// Re-export z for defensive validation in services
export { z } from 'zod';

// Admin schemas
export * from './admin/admin-schemas';
// Auth schemas
export * from './auth';
// Category taxonomy schemas
export * from './content/category-schemas';
// Content management schemas
export * from './content/content-schemas';
// Creator onboarding schemas
export * from './identity/onboarding-schema';
// User schemas
export * from './identity/user-schema';
// Image validation utilities
export * from './image';
// Primitive validation schemas (reusable)
export * from './primitives';
// Everything that loads no zod (@codex/validation/pure), text extraction included
export * from './pure';
// Access schemas
export * from './schemas/access';
// Agreements schemas (Codex-hqke2 — WP-3 of Codex-nk4km)
export * from './schemas/agreements';
// Brand token-override rule: save and render share it (Codex-403d3)
export * from './schemas/brand-tokens';
// Course monetization schemas (Codex-2pryk WP-6 · SPEC §7)
export * from './schemas/course-commerce';
// Fee configuration schemas (Codex-m644n)
export * from './schemas/fee-config';
// Dated fee changes: cancel, upcoming fees (Codex-2hxff.33)
export * from './schemas/fees';
// File upload schemas
export * from './schemas/file-upload';
// The Front's settings: one column beside the brand row (Codex-4mxee.12.3)
export * from './schemas/front';
// Journey member-surface route schemas (Codex-2pryk Round-D)
export * from './schemas/journeys';
// Page-kit v2 vocabulary — zod twin of kit/model/ids.ts (landing-builder contract §2)
export * from './schemas/landing-page';
// Live media status (Codex-l2c48.9)
export * from './schemas/media-status';
// Notification schemas
export * from './schemas/notifications';
// Organization member schemas
export * from './schemas/organization';
// The portal maker: its document and its requests
export * from './schemas/portals';
// Purchase schemas
export * from './schemas/purchase';
// Settings schemas
export * from './schemas/settings';
// Subscription schemas
export * from './schemas/subscription';
// Support refunds: the platform-owner refund screen and queue (Codex-2hxff.28)
export * from './schemas/support';
// Transcoding schemas (RunPod webhooks, transcoding API)
export * from './schemas/transcoding';
// Shared schemas (pagination, etc)
export * from './shared/pagination-schema';
// Free-text search: the one builder + the client-side length floor (Codex-k618q)
export * from './shared/search-schema';
// SVG upload sanitising (runs on Workers, Codex-kcr87)
export * from './svg-sanitize';
