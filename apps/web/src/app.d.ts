// See https://svelte.dev/docs/kit/types#app.d.ts
/// <reference types="@cloudflare/workers-types" />

import type { SessionData, UserData } from '$lib/types';

declare global {
  namespace App {
    interface Locals {
      /** Authenticated user data (null if not authenticated) */
      user: UserData | null;
      /** Session data (null if no valid session) */
      session: SessionData | null;
      /** User ID shortcut (null if not authenticated) */
      userId: string | null;
      /** Unique request ID for tracing */
      requestId: string;
      /**
       * This request's viewer-fact reads, each sent once and shared by the
       * loads that ask it (`$lib/server/request-reads`). Per request only:
       * never carried to another request or person.
       */
      requestReads?: Map<string, Promise<unknown>>;
      /**
       * Why this request's page may not be kept as its org's Front copy
       * (Codex-4mxee.13.1): each read that failed and fell back to an empty
       * value names itself here (`markNotKept`, `$lib/server/front-copy`).
       * The edge step keeps a copy only when nothing is named by the time the
       * page has finished streaming.
       */
      notKept?: string[];
    }

    interface Platform {
      env: {
        ENVIRONMENT?: string;
        DATABASE_URL?: string;
        SESSION_SECRET?: string;
        AUTH_WORKER_URL?: string;
        API_URL?: string;
        ORG_API_URL?: string;
        ECOM_API_URL?: string;
        ADMIN_API_URL?: string;
        CONTENT_API_URL?: string;
        IDENTITY_API_URL?: string;
        MEDIA_API_URL?: string;
        NOTIFICATIONS_API_URL?: string;
        /** Cloudflare Analytics Engine dataset for metrics */
        ANALYTICS?: AnalyticsEngineDataset;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ASSETS?: any;
        /** Versioned cache KV namespace */
        CACHE_KV?: KVNamespace;
        /**
         * Public R2 buckets served by the CDN asset hook (WP-2). The production
         * `*.revelations.studio/*` route shadows the cdn-assets / cdn-platform
         * R2 custom domains, so the worker serves these public buckets itself.
         * Only bound in environments where the shadowing wildcard exists.
         */
        ASSETS_BUCKET?: R2Bucket;
        PLATFORM_BUCKET?: R2Bucket;
      };
      context: ExecutionContext;
      /** As the adapter types it: Workers' `caches.default` beside the DOM's. */
      caches: CacheStorage & { default: Cache };
    }

    interface Error {
      message: string;
      code?: string;
      /**
       * An ISO-8601 instant after which a refused write can succeed. Set by
       * `updateCourseMonetisation` for a course plan Stripe refuses until the
       * hour turns (Codex-2hxff.66); the browser shows it in local time.
       */
      retryAfter?: string;
      /**
       * Why a write was refused, from the worker's `details.reason` (a
       * ServiceError context field, client-facing by design). Set by
       * `forwardClientErrors`; the agreement dialogs read it
       * (`RecipientCannotHoldAgreementError`, Codex-2hxff.76/.77).
       */
      reason?: string;
      /**
       * The course page slots whose media was deleted, from a publish refused
       * with `details.code: 'MEDIA_DELETED'` (Codex-6sbn1). Set by
       * `saveJourneyPage`; the page builder names them and opens Settings.
       */
      slots?: string[];
    }

    interface PageData {
      user: UserData | null;
      /**
       * The page as the org's look draws it, when it has one and this page is
       * drawn (`$lib/look/pages`): the org layout links its stylesheet.
       */
      drawn?: { sheet: string } | null;
    }

    /** Shallow-routing state (`pushState`/`replaceState`), restored on Back and Forward. */
    interface PageState {
      /**
       * The draft a new piece's editor made, set when it swaps its address
       * to the draft's edit page. Back to that entry restores it, and the
       * new-piece page opens the draft rather than a blank editor.
       */
      editorDraftId?: string;
      /**
       * A sheet or the search open as a history step, for someone inside
       * an org (Codex-4mxee.4.5): Back closes it before it leaves the page.
       * See `$lib/components/layout/frame-steps`.
       */
      frame?: 'you' | 'search' | 'piece';
      /**
       * How many things are raised over the page at this step (a sheet, a
       * card's menu, the whole screen), one step for each: Back puts away the
       * last (`$lib/look/drawn/parts/step.svelte`).
       */
      raised?: number;
      /**
       * Where they are inside a portal, as its address says it (`home`, or a
       * practice's), when each move there is a step in history
       * (`$lib/portals/inside/walk.svelte`): Back goes to the one before.
       */
      insideAt?: string;
      /**
       * The plan in this step's address (`?tierId=` on pricing) has been acted
       * on: Back to it must not open a checkout again (`$lib/pricing/checkout`).
       */
      planAsked?: boolean;
      /**
       * The immersive listening view open, as a history step
       * (Codex-4mxee.10.6): Back closes it before it leaves the page.
       * See `$lib/components/AudioPlayer/ImmersiveShaderPlayer.svelte`.
       */
      immersive?: boolean;
    }
  }
}

export {};
