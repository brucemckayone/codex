/**
 * Notifications Services Export
 *
 * Centralizes all service exports for the notifications package.
 */

// Branding Cache
export { BrandingCache } from './branding-cache';
// Which mail service sends, and what follows a refusal
export {
  type CloudflareRoute,
  cloudflareRoute,
} from './cloudflare-route';
// What becomes of an email after a service took it
export {
  EmailOutcomeService,
  type OutcomeNoted,
} from './email-outcome-service';
// Notification Preferences Service
export {
  NotificationPreferencesService,
  type UserNotificationPreferences,
} from './notification-preferences-service';
// Notifications Service
export { NotificationsService } from './notifications-service';
// Template Service
export { TemplateService } from './template-service';

/**
 * Module augmentation for @codex/shared-types
 * Adds notification services to the Variables.services object
 */
declare module '@codex/shared-types' {
  interface Variables {
    services?: {
      templates?: import('./template-service').TemplateService;
      notifications?: import('./notifications-service').NotificationsService;
      preferences?: import('./notification-preferences-service').NotificationPreferencesService;
    };
  }
}
