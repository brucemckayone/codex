<script lang="ts">
  /**
   * Root layout - thin shell providing global styles, view transitions, and user context.
   * Each route group (platform, org, creators) owns its own header/footer chrome.
   */
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { afterNavigate, invalidate, onNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { NavigationProgress, SkipLink, Toaster } from '$lib/components/ui';
  import {
    decideAuthRevalidation,
    type VisibilityState,
  } from '$lib/auth/session-visibility-sync';
  import { shouldScrollToTopOnNav } from '$lib/auth/scroll-reset-on-nav';
  import { askAnew, lookOnTheWayBack, WHO_META, whoIsHere } from '$lib/auth/whose-page';
  import { staysWithNoLine } from '$lib/client/no-line';
  import { reconcileStateOwner } from '$lib/client/user-scoped-state';
  import { pageTransition } from '$lib/motion/view-transition';
  import { ownerName } from '$lib/utils/page-title';
  import type { LayoutData } from './$types';
  import '../lib/styles/global.css';

  const AUTH_RECHECK_COOLDOWN_MS = 60_000;

  const { data, children }: { data: LayoutData; children: Snippet } = $props();

  // ── Head tags this layout OWNS, rendered from page data (O32) ───────────────
  /**
   * Whose site this is, for the card a shared link makes: the space's on its
   * own pages, and on the sign-in pages at its address (`branding`), which
   * every space shares. The platform's everywhere else, and where the space
   * could not be read.
   */
  const siteName = $derived.by(() => {
    const { org, branding } = page.data as Record<
      string,
      { name?: string } | null | undefined
    >;
    const route = page.route.id ?? '';
    if (route.startsWith('/_org/')) return ownerName(org);
    return ownerName(route.startsWith('/(auth)/') ? branding : null);
  });

  /**
   * `<meta name="description">` and `og:type` were emitted below as fixed
   * literals, on every page. `<svelte:head>` dedupes only `<title>`, so a page
   * that set its own did not override this one — it APPENDED, and the layout's
   * tag came first. Measured on a journey sell page, in document order:
   *
   *     meta[property="og:type"]  ["website", "product"]
   *     meta[name="description"]  ["Discover transformative content from
   *                                 independent creators", "<the course lede>"]
   *
   * A parser takes the FIRST value of a repeated Open Graph property, so the
   * page's `og:type="product"` was dead on arrival, and the search snippet of
   * every page with real copy was shadowed by the platform tagline.
   *
   * The fix is for this layout to keep emitting exactly ONE of each and take the
   * value from the page: a load publishes `pageMeta`, and the literals below are
   * only the fallback for a route that publishes none. So a page overrides
   * instead of duplicating — and a page that says nothing is unchanged.
   *
   * MIGRATION STATE, stated plainly rather than implied: only the journey sell
   * page publishes `pageMeta` today. Every other surface still emits its own
   * `<meta name="description">` inline and therefore still duplicates, exactly as
   * it did before this change. That is deliberate — those files belong to other
   * work — and it is the safe direction: no page can end up with NO description,
   * because the fallback here is unconditional. Migrating one is two moves:
   * return `pageMeta` from its load, delete the inline tag from its markup.
   * Remaining: ContentDetailView, the org landing/explore/creators/pricing pages,
   * the four `(platform)` pages and `_creators/[username]`.
   */
  interface PageMeta {
    /** The page's own meta description. Empty/absent → the platform default. */
    description?: string;
    /** The page's Open Graph vertical (`product`, `article`, `video.other`, …). */
    ogType?: string;
  }

  const PLATFORM_DESCRIPTION =
    'Discover transformative content from independent creators';

  // `App.PageData` declares only `user` (`src/app.d.ts`), and widening it is not
  // this file's to do, so the convention is read through a narrow local cast —
  // a named shape, never `any`. `page.data` is the MERGED data of every load for
  // the current route, so a page-level load's `pageMeta` is visible here.
  const pageMeta = $derived(
    (page.data as { pageMeta?: PageMeta } | undefined)?.pageMeta
  );
  const metaDescription = $derived(
    pageMeta?.description || PLATFORM_DESCRIPTION
  );
  const ogType = $derived(pageMeta?.ogType || 'website');

  // ── Identity-change guard (Codex-1g5lh.17) ────────────────────────────
  // Persisted client state (`codex-following`, `codex-library`,
  // `codex-playback-progress`, …) lives under GLOBAL storage keys with no user
  // id, so without this the next user to sign in on this browser reads the
  // previous user's data. `reconcileStateOwner` compares the authenticated
  // user against the owner marker recorded on THIS origin and wipes the
  // user-scoped stores on a mismatch.
  //
  // Called here, in the root layout, for two reasons:
  //   1. It is the only component that renders on EVERY origin — platform,
  //      `{slug}.<base-domain>`, and `creators.<base-domain>`. localStorage is
  //      partitioned per origin, so a guard on any one origin cannot fix the
  //      others; this one runs wherever the user actually lands.
  //   2. It is called SYNCHRONOUSLY in the script body, not in `onMount`.
  //      Svelte runs child `onMount` callbacks before the parent's, so an
  //      `onMount` here would fire AFTER `_org/[slug]/+layout.svelte` has
  //      already consulted `followingStore.has()` to decide whether to
  //      hydrate from the server — and a stale `true` there suppresses the
  //      very fetch that would correct it. Init order puts the wipe ahead of
  //      every descendant's init and every `onMount` in the tree.
  //
  // Reading `data` at init is the POINT here — the whole job is to act on the
  // identity this document was loaded with, before anything reads the stores.
  // Later changes are picked up by the `$effect` below.
  // svelte-ignore state_referenced_locally
  reconcileStateOwner(data.user?.id);

  // A client-side navigation can change identity with no new document —
  // `invalidate('app:auth')` below, or login's `use:enhance` → `update()` →
  // `invalidateAll()`, both re-run the root load and swap `data.user` in
  // place. `$effect` catches those; the synchronous call above already
  // handled the first render, so this is a no-op until the id actually moves.
  // Plain `let`, deliberately NOT `$state`: it is a snapshot of what we last
  // reconciled, and making it reactive would put it in the effect's own
  // dependency set — the effect would re-run once on every write for nothing.
  // svelte-ignore state_referenced_locally
  let reconciledUserId: string | null | undefined = data.user?.id;
  /** Whom this page was made for, while it is asked whether they are here still. */
  let doubted: string | null = null;
  $effect(() => {
    const currentUserId = data.user?.id;
    if (currentUserId === reconciledUserId) return;
    const was = reconciledUserId;
    reconciledUserId = currentUserId;
    reconcileStateOwner(currentUserId);
    // Signed out, or somebody else, in another tab: the rest of this page is
    // still what it was made of for them.
    if (was && was === doubted) askAnew();
  });

  // Back to a page the server did not draw (the studio); for every other its
  // head has looked already (`app.html`).
  // svelte-ignore state_referenced_locally
  if (browser) lookOnTheWayBack(data.user?.id);

  // ── Cross-subdomain + cross-device auth sync ──────────────────────────
  // Decision logic lives in $lib/auth/session-visibility-sync (unit-tested
  // pure function). This handler adapts it to the DOM.
  onMount(() => {
    let lastRecheckMs = 0;

    function handleVisibility() {
      const madeFor = data.user?.id ?? null;
      const decision = decideAuthRevalidation({
        visibilityState: document.visibilityState as VisibilityState,
        here: whoIsHere(document.cookie),
        madeFor,
        nowMs: Date.now(),
        lastRecheckMs,
        cooldownMs: AUTH_RECHECK_COOLDOWN_MS,
      });

      if (decision.action === 'invalidate') {
        doubted = madeFor;
        lastRecheckMs = Date.now();
        void invalidate('app:auth');
      }
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  });

  // ── Scroll-to-top guard ──────────────────────────────────────────
  // SvelteKit's default scroll handling is visually masked by the named
  // 'page-content' view transition. Decision logic lives in
  // $lib/auth/scroll-reset-on-nav (unit-tested pure function).
  afterNavigate((navigation) => {
    // Defensive optional chains on `.url` — TS types claim it's non-null but
    // first-load / HMR edge cases hit this code with `from.url`/`to.url` null.
    const reset = shouldScrollToTopOnNav({
      type: navigation.type,
      fromPathname: navigation.from?.url?.pathname,
      toPathname: navigation.to?.url?.pathname,
      toHash: navigation.to?.url?.hash,
    });
    if (reset) requestAnimationFrame(() => window.scrollTo(0, 0));
  });

  // A new place arrives with a quick fade, never under Reduce Motion
  // ($lib/motion/view-transition, Codex-4mxee.4.1).
  onNavigate((navigation) => pageTransition(navigation));

  // With no line the page, and what is playing, stays where it is.
  staysWithNoLine();

</script>

<svelte:head>
  <!-- Whom this page was made for. The browser may bring it back later, when they
       are signed out: `$lib/auth/whose-page`. -->
  {#if data.user}<meta name={WHO_META} content={data.user.id} />{/if}
  <!--
    ONE of each, from the page's own data — see `pageMeta` above for the
    duplication this replaces. `og:site_name` is whose site it is (`siteName`),
    never the page's to say.
  -->
  <meta name="description" content={metaDescription} />
  <meta property="og:site_name" content={siteName} />
  <meta property="og:type" content={ogType} />
  <!--
    An org's address installs the org: its layout links its own manifest and
    touch icon (Codex-4mxee.10.5), so the platform's are left off org routes.
  -->
  {#if !page.route.id?.startsWith('/_org/')}
    <link rel="manifest" href="/manifest.json" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  {/if}
</svelte:head>

<SkipLink />

<!-- The FALLBACK bar. It sits above every route group's chrome, so it can never
     inherit an org's brand; `_org/[slug]/+layout.svelte` and, on an org host,
     `(auth)/+layout.svelte` mount their own inside their brand scope, and this
     one stands down while one is mounted (Codex-451j0). -->
<NavigationProgress placement="root" />

{@render children()}

<Toaster />

