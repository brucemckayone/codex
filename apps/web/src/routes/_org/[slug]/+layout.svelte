<script lang="ts">
  /**
   * Organization layout - for {slug}.revelations.studio routes
   * Wires OrgHeader component and injects org brand colors as CSS variables.
   * Hides org chrome (header/footer) when inside the studio, which has its own layout.
   *
   * Branding injection: sets `data-org-brand` attribute and `--org-brand-*` CSS
   * custom properties to override both legacy and modern design tokens. Uses
   * `color-mix(in oklch, ...)` to derive hover/active/subtle variants from base colors.
   *
   * Caching: mirrors the platform layout pattern — $effect watches data.versions
   * for staleness, visibilitychange re-runs the server load on tab return.
   */
  import type { Snippet } from 'svelte';
  import { onMount, untrack } from 'svelte';
  import { browser } from '$app/environment';
  import { afterNavigate, beforeNavigate, invalidate, pushState, replaceState } from '$app/navigation';
  import { navigating, page } from '$app/state';
  import { shownLook } from '$lib/look/shown';
  import { ownMoves } from '$lib/motion/own-moves';
  import { isPlaceMove } from '$lib/motion/place-move';
  import { buildPlatformUrl } from '$lib/utils/subdomain';
  import type { LayoutData } from './$types';
  import { SidebarRail } from '$lib/components/layout/SidebarRail';
  import {
    rememberSidebarFold,
    type SidebarFold,
  } from '$lib/components/layout/SidebarRail/sidebar-fold';
  import { ActionBar } from '$lib/components/layout/ActionBar';
  import {
    closeStepMove,
    type FrameStep,
    openStepMove,
    type StepMove,
    stepsOpen,
  } from '$lib/components/layout/frame-steps';
  import { DockBannerHost } from '$lib/components/layout/DockBanner';
  import GlobalPlayer from '$lib/components/player/GlobalPlayer.svelte';
  import { player, setPlayerHost } from '$lib/components/player/global-player.svelte';
  import { sidePanelShown } from '$lib/components/layout/SidePanelPage/side-panel.svelte';
  import { MobileBottomNav, MobileBottomSheet } from '$lib/components/layout/MobileNav';
  import { FrameTopBar } from '$lib/components/layout/FrameTopBar';
  import PieceHoldHost from '$lib/components/piece/PieceHoldHost.svelte';
  import { peekState } from '$lib/piece/peek-state.svelte';
  import PiecePeekHost from '$lib/components/piece/PiecePeekHost.svelte';
  import { pieceHold } from '$lib/piece/piece-hold.svelte';
  import type { PageData as PiecePageData } from './(space)/content/[contentSlug]/$types';
  import CommandPaletteSearch from '$lib/components/search/CommandPaletteSearch.svelte';
  import SearchScreenHost from '$lib/components/search/SearchScreenHost.svelte';
  import { ShaderHero } from '$lib/components/ui/ShaderHero';
  import { shaderLive } from '$lib/components/ui/ShaderHero/shader-live.svelte';
  import { heroShaderActive, orgShader } from '$lib/page-builder/org-grounds';
  import { NavigationProgress } from '$lib/components/ui/Feedback/NavigationProgress';
  import HealthBanner from '$lib/components/subscription/HealthBanner.svelte';
  // Every brand face's own fallback, so a face on its way draws on its lines (Codex-61zsk.61).
  import '$lib/styles/tokens/font-fallbacks.css';
  import { withFallback } from '$lib/brand-editor/font-fallbacks';
  import { darkGround, groundLuminanceVars, paintableColour } from '$lib/brand-editor/ground';
  import { brandEditor, initBrandPreviewBridge, injectTokenOverrides, injectDarkTokenOverrides, clearTokenOverrides, parseDarkColorOverrides, tokenOverrideStyle, writeBackLayoutBrandInputs } from '$lib/brand-editor';
  import { getStaleKeys, resolveStaleCacheTargets, updateStoredVersions } from '$lib/client/version-manifest';
  import { ORG_APP_ICON_PATH, ORG_MANIFEST_PATH } from '$lib/org-app/app-icon';
  import { followingStore } from '$lib/client/following.svelte';
  import { getFollowingStatus } from '$lib/remote/org.remote';
  import { readOrgVersionsNow } from '$lib/remote/org-sets.remote';
  import type { OrgSetName, SomeSets } from '$lib/org-copy/sets';
  import { showsOrgFooter } from '$lib/components/layout/org-footer';
  import { PLATFORM_NAME } from '@codex/constants';
  import * as m from '$paraglide/messages';
  import { followLayoutBackground } from '$lib/utils/root-background';
  import { DEFAULT_CARD_STYLE } from '@codex/validation/pure';
  import { setCardStyleContext } from '$lib/card-styles/context';
  import { provideHeld } from '$lib/for-you/held.svelte';
  import { cardStyleVars, resolveCardStyle } from '$lib/card-styles/resolve';
  import { cardStyleHref } from '$lib/card-styles/stylesheets';

  interface Props {
    data: LayoutData;
    children: Snippet;
  }

  const { data, children }: Props = $props();

  // ── Read when needed, never with the frame (Codex-4mxee.10.15) ────
  // The frame loads on every place, so what it imports statically every
  // place pays for before it can start. These run later or only for some:
  // a phone's peek draws the piece route's own page (Codex-4mxee.9.1), read
  // when a peek first opens; the collections refresh when a version moves;
  // progress sync runs only for someone signed in. Each is its own read,
  // kept once taken.
  const readPiecePage = async () =>
    (await import('./(space)/content/[contentSlug]/+page.svelte')).default;
  const readCollections = () => import('$lib/collections');
  /*
    The browser's copy of the org's sets, loaded LAZILY (part 10.10): a place
    drawn from it imports it itself and takes the frame's sets before it
    draws (`ensureDrawn` in its load; For you in its own start), so here it
    is only kept for the next move. Imported statically, it was in every
    place's script, a portal's inside and a piece's page too (the
    dashboard's script went over its cap). On a place drawn from it the
    module is already loaded, so this resolves at once.
  */
  const readCopy = () =>
    import('$lib/org-copy/org-copy.svelte').then((module) => module.orgCopy);
  let progressSync: Promise<typeof import('$lib/collections/progress-sync')> | null = null;

  // Studio routes have their own header/sidebar — hide the org chrome
  const isStudio = $derived(page.url.pathname.startsWith('/studio'));
  // The page kit's gallery stands in for a live page (its screenshot mode),
  // so the shader-backed page rules below apply there as on a live page.
  const isKitGallery = $derived(page.url.pathname.startsWith('/studio/page-kit'));
  // Landing page needs mix-blend-mode to reach the shader canvas,
  // which requires dropping view-transition-name (it creates isolation).
  // Someone inside gets For you at `/` instead (Codex-4mxee.5.1), a page of
  // the frame like Browse: it keeps the frame's page ground and transition.
  const isLanding = $derived(page.url.pathname === '/' && !data.inside);
  // At `/` everyone not inside gets the Front (Codex-4mxee.12.1), which
  // brings its own bar and footer and draws the org's world itself: the
  // frame's shader, sidebar, footer and dock stand down under it, so the
  // page holds ONE WebGL context. The studio's preview of it draws it too
  // (Codex-4mxee.12.3).
  const isFront = $derived(
    isLanding || page.url.pathname === '/brand-preview/front'
  );

  // ── A move between places (Codex-4mxee.10.18; prototype H, M1 section 3) ──
  // Only the place moves, and it is no view transition (`place-move.ts`). The
  // old place answers the press at once, dimming a little from the frame of
  // the press while the next one loads (`navigating` is set then, before any
  // load); H has no leaving fade, so it is gone when the new one is drawn,
  // and the new one fades in. Its fade starts in the flush that draws it:
  // `page` and the new page are committed together, and an effect runs
  // before the browser paints. `afterNavigate` is too late: it waits for
  // the router to settle, and under load the new place was painted whole,
  // then blanked and faded in (a blink). A press clears an arrival still
  // running, so the dim wins; at the commit the arrival wins, as the new
  // place is drawn while the move is still `navigating`. Its end clears
  // it, so a press that goes nowhere never replays it. A held press
  // (PieceHoldHost: a card growing into its page, a portal's inside or sales
  // page, For you) does neither: its held page is the new one's first frame.
  // Where a look draws its own moves the dim is the same, and the arrival is
  // the look's (`$lib/motion/own-moves`).
  const leaving = $derived(
    isPlaceMove(navigating.from, navigating.to) && !pieceHold.current
  );
  let arriving = $state(false);
  const placePath = $derived(page.url.pathname);
  $effect(() => {
    if (leaving) untrack(() => (arriving = false));
  });
  $effect(() => {
    void placePath;
    if (untrack(() => leaving)) arriving = true;
  });
  // The fade runs on the place's children; one ending is the arrival's end.
  function arrived(event: AnimationEvent) {
    if (event.target instanceof Element && event.target.parentElement === event.currentTarget) {
      arriving = false;
    }
  }

  // /about, /terms and /privacy exist ONLY in the (platform) route group. This
  // layout renders on a TENANT host, where hooks.ts rewrites a relative
  // `/terms` to `/_org/<slug>/terms` — a route that does not exist — so all
  // three 404'd on every org subdomain (Codex-6wkr1). Pinned to the apex, which
  // is a different origin, so an absolute URL is required exactly as it is for
  // buildOrgUrl. One canonical document per legal page, not one per tenant.
  // The apex is the viewer's OWN environment's: a staging org host resolves to
  // the staging apex, never production (Codex-a9kn0).
  const platformAboutUrl = $derived(buildPlatformUrl(page.url, '/about'));
  const platformTermsUrl = $derived(buildPlatformUrl(page.url, '/terms'));
  const platformPrivacyUrl = $derived(buildPlatformUrl(page.url, '/privacy'));

  // ── The frame (Org Home epic 4) ──────────────────────────────────
  // Someone inside (following, bought or a member: `$lib/server/viewer-inside`)
  // gets the app's frame: the sidebar's places and lists, the action bar, the
  // dock's places. Everyone else keeps today's shell until the Front (epic 12).
  // Never in the studio, which has its own.
  const inside = $derived(data.inside && !isStudio);
  // So that no card asks somebody inside the price of what they have.
  provideHeld({ inside: () => inside, orgId: () => data.org.id });

  // ── The browser's copy of the org's sets (Codex-4mxee.10.9) ──────
  // For someone inside, the frame's load brings the org's catalogue and their
  // standing here; the browser keeps them (`$lib/org-copy`), and the
  // local-first places draw from that copy, so a move to them asks nothing.
  // Kept whenever the frame's load runs; a place drawn from the copy has
  // already taken them before it draws (`readCopy` above). The standing's
  // follow answers the follow store at once: no read of its own.
  function takeSets(sets: SomeSets) {
    if (sets.standing?.ok) followingStore.hydrate(sets.orgId, sets.standing.value.following);
    void readCopy().then((orgCopy) => orgCopy.take(sets));
  }
  untrack(() => {
    if (browser && data.sets) takeSets(data.sets);
  });
  // Re-taken only when the frame's sets change: the take reads the copy it
  // writes, so it is untracked (else the effect re-runs on its own write).
  $effect.pre(() => {
    const sets = data.sets;
    if (sets) untrack(() => takeSets(sets));
  });
  // On a place not drawn from them the frame streams the sets
  // (Codex-4mxee.10.10): taken when they arrive, for the next move.
  $effect(() => {
    const later = data.setsLater;
    if (!later) return;
    void later.then((sets) => {
      if (sets) untrack(() => takeSets(sets));
    });
  });
  // A piece's page lies over the frame (Codex-4mxee.9.1; prototype H): no
  // phone top bar or dock, no lone Search on the bar. Known by its route, so
  // the server's first paint is covered too. (A peek leaves the frame under
  // its scrim; pulled up, its sheet covers it.)
  // The inside of a portal is a page of its own over the whole window
  // (Codex-4mxee.11.1; prototype H round P8), as the sales page below is.
  // A look draws it as a page of the space, with the frame round it.
  const portalInside = $derived(
    !data.look && page.route.id === '/_org/[slug]/(space)/journeys/[journeySlug]/dashboard'
  );
  const covered = $derived(
    inside &&
      ((!data.look && page.route.id === '/_org/[slug]/(space)/content/[contentSlug]') ||
        portalInside)
  );
  // A portal's sales page covers the whole window (Codex-4mxee.10.2; prototype
  // H `pdesk=window`), over the sidebar and the dock. It is fixed inside the
  // main column, which is its own stacking context (z-index 1, below), so the
  // column is lifted over them while it shows.
  // Drawn by a look, it is the whole window by itself and scrolls with it, as
  // the Front does: no frame round it, ours or today's, and nothing to lift
  // over. So the player floats there, with no bar to stand in.
  // The portal maker's preview shows that same page, so it stands the same way.
  const onSalesPage = $derived(
    page.route.id === '/_org/[slug]/(space)/journeys/[journeySlug]' ||
      page.route.id === '/_org/[slug]/(space)/brand-preview/portal'
  );
  // A page that failed is not it: that one stands in the frame.
  const drawnSales = $derived(!!data.look && onSalesPage && !page.error);
  // The Front as a look draws it stands under the visitors' bar, and has an
  // ending and a foot of its own.
  const drawnFront = $derived(!!data.look && isFront && !page.error);
  const bare = $derived((isFront && !data.look) || drawnSales);
  const framed = $derived(inside && !drawnSales);
  const salesPage = $derived((onSalesPage && !drawnSales) || portalInside);
  // The one player that carries on between pages (Codex-4mxee.8.1): every
  // page of the org's space plays in it; the studio's previews play their own.
  setPlayerHost(() => !isStudio);
  // The sidebar's fold: what the server read from its cookie, until it is
  // changed here (then this page's choice, remembered for the next).
  let foldChosen = $state<SidebarFold | null>(null);
  const sidebarFold = $derived(foldChosen ?? data.sidebarFold);
  function changeSidebarFold(next: SidebarFold) {
    foldChosen = next;
    rememberSidebarFold(next);
  }

  // ── What is open: the search, and the phone's More sheet (a visitor's:
  //    someone inside has the You page instead, Codex-4mxee.10.5) ──
  // For someone inside, each is a history step (Codex-4mxee.4.5, round 9:
  // `$lib/components/layout/frame-steps`), so on a phone Back closes it before
  // it leaves the page. What shows is held here, so a close never waits on
  // the browser's Back; it follows the step on Back and Forward. So it is for
  // a visitor in the frame a look draws them. Everyone else keeps today's:
  // opening and closing touch no history.
  const isStep = () => inside || visiting;
  const shown = $state<Record<FrameStep, boolean>>({ search: false, you: false });
  // A result or a link inside the step was opened: it closes, and the new
  // page goes on top of its step, so Back comes back to it.
  let leavingStep = false;
  function noteLeavingStep() {
    leavingStep = true;
  }

  // A place in the drawn Menu was pressed. The Menu is not somewhere to come
  // back to: its step stays as the page alone, and Back from there shows that.
  function leaveMenu() {
    noteLeavingStep();
    if (page.state.frame === 'you') replaceState('', { ...page.state, frame: undefined });
  }

  function moveStep(move: StepMove, step: FrameStep) {
    if (move === 'push') pushState('', { ...page.state, frame: step });
    else if (move === 'replace') replaceState('', { ...page.state, frame: step });
    else if (move === 'back') history.back();
  }

  function setShown(step: FrameStep, next: boolean) {
    shown[step] = next;
    // Said by a press where nothing is a step, it was never taken back.
    if (next) leavingStep = false;
    if (!isStep()) return;
    if (next) {
      // In the press itself, before anything awaits: iOS opens the keyboard
      // only for a focus inside the tap.
      moveStep(openStepMove(step, page.state.frame), step);
      return;
    }
    // Closed by its own controls, or because something in it was opened? A
    // result or link says so (noteLeavingStep) in this same task, so decide
    // once the task has run.
    queueMicrotask(() => {
      const leaving = leavingStep;
      leavingStep = false;
      moveStep(closeStepMove(step, page.state.frame, leaving), step);
    });
  }

  // Back and Forward: what shows follows the history entry you are on.
  let followed = false;
  $effect(() => {
    if (!isStep()) {
      // A visitor has gone on to a page with no such steps (a portal's own):
      // what was open on the last one is not opened over this one.
      if (followed) untrack(() => (shown.search = shown.you = false));
      followed = false;
      return;
    }
    followed = true;
    const onStep = stepsOpen(page.state.frame);
    untrack(() => {
      shown.search = onStep.search;
      shown.you = onStep.you;
    });
  });

  // ── Branding ─────────────────────────────────────────────────────
  // Raw inputs — the CSS file (org-brand.css) derives the full palette
  // from these via OKLCH relative color syntax.
  const brandPrimary = $derived(data.org?.brandColors?.primary ?? undefined);
  const brandSecondary = $derived(data.org?.brandColors?.secondary ?? undefined);
  const brandAccent = $derived(data.org?.brandColors?.accent ?? undefined);
  // A background the nudge cannot measure is not painted (`paintableColour`).
  const brandBackground = $derived(paintableColour(data.org?.brandColors?.background));

  // Dark-mode color overrides — parsed once from the JSON string stored in
  // branding_settings.dark_mode_overrides (Partial<ThemeColors> shape).
  // SSR-rendered so dark-mode visitors receive the correct override values
  // on first paint with no client-side JS required (fix for Codex-lqvyy).
  // Malformed JSON or missing fields silently return null/undefined — the
  // CSS fallback chain `var(--brand-color-dark, var(--brand-color, ...))`
  // handles per-field absence.
  const darkColorOverrides = $derived(
    parseDarkColorOverrides(data.org?.brandFineTune?.darkModeOverrides)
  );
  // Each painted only as a hex, like the light colours the API validates
  // (`paintableColour`); any other form falls back to the light one.
  const brandPrimaryDark = $derived(paintableColour(darkColorOverrides?.primaryColor));
  const brandSecondaryDark = $derived(paintableColour(darkColorOverrides?.secondaryColor));
  const brandAccentDark = $derived(paintableColour(darkColorOverrides?.accentColor));
  // The ground the dark theme paints: the org's own dark ground, else one made
  // from its light ground, same hue, much darker (round B3, `darkGround`).
  const brandBackgroundDark = $derived(
    darkGround({ background: brandBackground, backgroundDark: darkColorOverrides?.backgroundColor })
  );
  // The binding ground's luminance, the hardest surface painted from the
  // background, which org-brand.css nudges links and focus colours against
  // (Codex-mik4h).
  const groundVars = $derived(
    groundLuminanceVars({ background: brandBackground, backgroundDark: brandBackgroundDark })
  );

  const brandFontBody = $derived(data.org?.brandFonts?.body ?? undefined);
  const brandFontHeading = $derived(data.org?.brandFonts?.heading ?? undefined);
  const brandRadius = $derived.by(() => {
    const v = Number(data.org?.brandRadius);
    return Number.isFinite(v) ? `${v}rem` : undefined;
  });
  const brandDensity = $derived.by(() => {
    const v = Number(data.org?.brandDensity);
    return Number.isFinite(v) ? String(v) : undefined;
  });
  // When the brand editor is live-previewing, `pending` is authoritative —
  // including a REMOVED logo (pending.logoUrl === null). The old `?? data.org…`
  // fallback made a removal silently reappear as the server logo, so removing
  // the logo never previewed. Only fall back to the server value when the
  // editor is closed (a real visitor) or pending is genuinely absent.
  const brandLogoUrl = $derived(
    brandEditor.isOpen
      ? (brandEditor.pending?.logoUrl ?? undefined)
      : (data.org?.logoUrl ?? undefined)
  );
  // The nav/hero logo lives in shared components that read `org.logoUrl`
  // (server). Hand them an org whose logoUrl is the pending-aware value so logo
  // edits (add AND remove) preview live; a closed editor yields the server
  // logo unchanged, so real visitors are unaffected.
  const previewOrg = $derived(
    data.org ? { ...data.org, logoUrl: brandLogoUrl } : data.org
  );
  // ── The look (`$lib/look`) ────────────────────────────────────────
  // How this org's pages are drawn. Null is the platform's own; a look brings
  // its own ink, so the brand's colours, fonts and tokens stand aside for it.
  // Never in the studio itself; the brand page's framed preview is a real
  // page of the org, so it shows the look, tried on or saved (`$lib/look/preview`).
  // A page that failed stands in the frame. One that is the whole window by itself
  // brought it for this where it was at hand (`lost`); else its typeface alone
  // dresses nothing, and today's stands there, whole.
  const dress = $derived(page.error && data.look && 'lost' in data.look && data.look.lost ? data.look.lost : data.look);
  const look = $derived(isStudio || (page.error && !dress?.sheets) ? null : dress);
  // Up next open beside the page (from 1280, UpNextPanel): a page with no side
  // panel of its own moves aside for it, as for that panel (prototype H).
  // Drawn by a look it opens from wherever what plays is.
  const upNextBeside = $derived(
    player.upNext && !sidePanelShown() && (look?.Player ? !!player.piece : inside && player.docked)
  );
  const hasBranding = $derived(!!brandPrimary && !look);
  // Its frame, for someone inside, or a visitor's on a page drawn for them: an
  // each of one, never an {#if} child (async mode).
  const drawnFrame = $derived(look?.Start && !bare ? [look] : []);
  const visiting = $derived(!inside && drawnFrame.length > 0);
  // Today's stands wherever the look draws neither a frame nor the whole window.
  const todaysFrame = $derived(drawnFrame.length === 0 && !drawnSales);
  // The shared styles, then the page's own: it comes with the page (`drawnPage`)
  // and stays for the visit. The page that leaves is still seen for a moment
  // (`$lib/look/drawn/move`) and would be undressed; and Back finds it here.
  // So a name in it may style nothing on a page that isn't its own, and no lasting
  // sheet of today's anything of the look's: `$lib/look/sheets-apart.test.ts`.
  const opened: string[] = [];
  const lookSheets = $derived.by(() => {
    if (!look?.sheets) return [];
    // And the piece's in a phone's peek: it is drawn over the page, by its own data.
    const peeked = peekState.open?.data as { drawn?: App.PageData['drawn'] } | null | undefined;
    for (const own of [page.data.drawn?.sheet, peeked?.drawn?.sheet]) {
      if (own && !opened.includes(own)) opened.push(own);
    }
    return [...look.sheets, ...opened];
  });

  // Every input this element binds with `style:`, and its two brand
  // attributes, each in one place (Codex-q01h8). The markup renders them, and
  // the write-back after the token overrides restores them whenever the brand
  // editor is closed: its preview overwrote most of the properties and flipped
  // the attributes, clearBrandVars then removed every property, and Svelte
  // re-sets one only when its own value changes.
  const brandInputVars = $derived({
    '--brand-color': brandPrimary,
    '--brand-secondary': brandSecondary,
    '--brand-accent': brandAccent,
    '--brand-bg': brandBackground,
    '--brand-color-dark': brandPrimaryDark,
    '--brand-secondary-dark': brandSecondaryDark,
    '--brand-accent-dark': brandAccentDark,
    '--brand-bg-dark': brandBackgroundDark,
    '--brand-ground-y': groundVars['--brand-ground-y'],
    '--brand-ground-dark-y': groundVars['--brand-ground-dark-y'],
    '--brand-density': brandDensity,
    '--brand-radius': brandRadius,
    '--brand-font-body': brandFontBody ? withFallback(brandFontBody, `'${brandFontBody}'`) : undefined,
    '--brand-font-heading': brandFontHeading ? withFallback(brandFontHeading, `'${brandFontHeading}'`) : undefined,
    '--brand-shader-logo-url': brandLogoUrl,
  });
  const brandInputAttributes = $derived({
    'data-org-brand': hasBranding,
    'data-org-bg': !!brandBackground && !look,
  });

  // Shader-active flag (`data-hero-shader-active`). The page kit's see-through
  // "Moving background" surfaces (kit/styles/surfaces.css and friends, the live
  // veil in atmosphere-veil.ts) and this layout's own clearing rules below
  // read it. It starts as the page kit's rule (`orgShader`): the brand
  // editor's pending tokens while it is open, else the saved ones, and the
  // LIGHT `shader-preset` only. The server renders that. Once the fullpage
  // shader settles, what it reports (`shaderLive`) replaces the guess
  // (`heroShaderActive`). A shader that cannot draw then clears the gate, so
  // the surfaces stay opaque, and a dark-only preset that does draw sets it.
  // The home hero does not read this flag: its ink keys on ShaderHero's own
  // `data-live`.
  const shaderActive = $derived(
    heroShaderActive(
      orgShader(data.org, brandEditor.isOpen ? brandEditor.pending : null),
      shaderLive.state
    )
  );

  // Fine-tune branding fields — text/heading/body weight, shadow scale/color,
  // heading colour, etc. are now read exclusively from the tokenOverrides JSON
  // below and injected via injectTokenOverrides()/serverTokenOverrideStyle.
  // The previously broken-out columns (and corresponding $derived bindings to
  // --brand-shadow-scale / --brand-text-scale / --brand-heading-weight /
  // --brand-body-weight / --brand-shadow-color) were dropped in Codex-g49b4.

  // Token overrides from server — includes shader-* keys, color overrides, etc.
  // Parsed from the JSON string stored in branding_settings.tokenOverrides.
  // These are injected as CSS vars via $effect so ShaderHero (and other consumers)
  // can read them via getComputedStyle on initial page load.
  const serverTokenOverrides = $derived.by(() => {
    const raw = data.org?.brandFineTune?.tokenOverrides;
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Record<string, string | null>;
      return Object.keys(parsed).length > 0 ? parsed : null;
    } catch {
      return null;
    }
  });

  // Codex-wwedk: parallel parse for the dark-theme tokenOverrides JSON.
  // Same shape as serverTokenOverrides, but emitted as `--brand-{key}-dark`
  // / `--color-{key}-dark` so org-brand.css's dark gate can pick them up.
  const serverDarkTokenOverrides = $derived.by(() => {
    const raw = data.org?.brandFineTune?.darkTokenOverrides;
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Record<string, string | null>;
      return Object.keys(parsed).length > 0 ? parsed : null;
    } catch {
      return null;
    }
  });

  // The org's card style (Codex-7104r). Every shared card under this layout
  // (ContentCard, JourneyEntryCard, CreatorCard, CreatorCarouselCard) reads it
  // from context, so no page passes it. While the brand editor is open its
  // pending map is the whole intended state (as for the hero flags above);
  // otherwise the saved map. Studio keeps the platform's own cards. Only the
  // chosen style's stylesheet is linked (in <svelte:head> below).
  const cardOverrides = $derived(
    brandEditor.isOpen ? (brandEditor.pending?.tokenOverrides ?? {}) : serverTokenOverrides
  );
  const cardStyle = $derived(isStudio ? DEFAULT_CARD_STYLE : resolveCardStyle(cardOverrides));
  const cardVars = $derived(cardStyleVars(cardStyle, cardOverrides));
  const cardStylesheet = $derived(cardStyleHref(cardStyle));
  setCardStyleContext({
    get style() {
      return cardStyle;
    },
    get vars() {
      return cardVars;
    },
  });

  // Server-render tokenOverrides as an inline style attribute on .org-layout
  // so shader-preset, shader-intensity, player/card/glass CSS vars etc. are
  // present in the initial SSR HTML — ShaderHero reads these via
  // getComputedStyle on mount and would otherwise initialise with the default
  // preset and flicker (fix for Codex-wcwpw).
  //
  // Codex-wwedk: also emits `${prop}-dark` variants for each darkTokenOverrides
  // entry so dark-mode visitors get the correct values on first paint without
  // a JS round-trip. CSS gates in org-brand.css read both via fallback chains.
  //
  // Gated on brandEditor.isClosed to avoid fighting the editor's imperative
  // injectBrandVars / removeOverrideVars calls during live preview. When the
  // editor closes (save or discard), the binding re-applies and the $effect
  // below idempotently re-injects to match.
  //
  // Built by tokenOverrideStyle alone: the hero logo's source test pins this
  // line, since what the style may carry is what that function emits.
  const serverTokenOverrideStyle = $derived(
    brandEditor.isClosed && !look
      ? tokenOverrideStyle(serverTokenOverrides, serverDarkTokenOverrides)
      : undefined
  );

  // Inject token overrides as CSS custom properties on the org layout element.
  // Runs on mount and whenever serverTokenOverrides changes (e.g. after branding save).
  // Skipped when brand editor is open — the editor's live injectBrandVars handles it.
  // This remains in addition to the SSR style binding above: idempotent with
  // the server render on cold load, and needed for the editor preview path
  // (editor opens → mutates → closes → this $effect re-injects server values).
  $effect(() => {
    if (!browser) return;
    const overrides = serverTokenOverrides;
    const darkOverrides = serverDarkTokenOverrides;
    const editorOpen = !brandEditor.isClosed;
    const drawn = !!look;

    const el = document.querySelector('.org-layout') as HTMLElement | null;
    if (!el) return;

    if (editorOpen) return; // Brand editor manages its own CSS injection

    // clearTokenOverrides drops every --brand-* / --color-* (including
    // -dark suffixed) override, so re-injection below restores both buckets.
    clearTokenOverrides(el);
    if (drawn) return; // The look has its own ink
    if (overrides) injectTokenOverrides(el, overrides);
    if (darkOverrides) injectDarkTokenOverrides(el, darkOverrides);
  });

  // Write this element's brand inputs back whenever the brand editor is
  // closed (Codex-q01h8, see brandInputVars). Otherwise it repeats what the
  // markup already set.
  writeBackLayoutBrandInputs(() => brandInputVars, () => brandInputAttributes);

  // Build Google Fonts URL from the brand's font families. An org that never
  // picked a font still RENDERS in the tokens' default, 'Inter' (typography.css),
  // so load it — otherwise every such org falls back to the one-weight
  // Arial-based 'Inter-fallback' face and a heading can never be bold.
  const googleFontsUrl = $derived.by(() => {
    if (look) return look.fonts;
    const families = [...new Set([brandFontBody ?? 'Inter', brandFontHeading ?? 'Inter'])];
    const params = families
      .map((f) => `family=${encodeURIComponent(f)}:wght@400;500;600;700`)
      .join('&');
    return `https://fonts.googleapis.com/css2?${params}&display=swap`;
  });

  // Google Fonts stylesheet is loaded directly in <svelte:head> below.
  // display=swap in the URL ensures text renders immediately with fallback fonts.

  /**
   * Act on a set of server versions against the ones this browser last saw.
   * `fresh`: they came with the frame's own load, whose sets were read just
   * now, so only the older client collections need telling. Otherwise (the
   * tab-return or move check, Codex-4mxee.10.9) only what moved is read
   * again: the frame's own parts (plans, the org's info, portals) re-run the
   * frame, which brings fresh sets and versions and comes back here `fresh`;
   * else the catalogue or the standing alone, in place, with no spinner. The
   * versions are recorded once the refresh has landed, so a failed one is
   * asked again at the next check.
   */
  function applyVersions(versions: Record<string, string | null>, fresh: boolean) {
    // Exact-key dispatch — reconstructs the server's version keys from
    // {orgId, userId, slug} so a new key can only ever fire an explicit
    // branch, never a substring accident (see resolveStaleCacheTargets).
    const stale = resolveStaleCacheTargets(getStaleKeys(versions), {
      orgId: data.org.id,
      userId: data.user?.id,
      slug: data.org.slug,
    });
    if (!fresh && (stale.has('plans') || stale.has('config') || stale.has('portals'))) {
      void invalidate('cache:org-versions');
      return;
    }
    if (stale.has('content') || stale.has('library') || stale.has('subscription')) {
      const { id: orgId, slug } = data.org;
      void readCollections().then((c) => {
        if (stale.has('content')) void c.invalidateCollection({ kind: 'content', orgId });
        if (stale.has('library')) void c.invalidateCollection('library');
        if (stale.has('subscription')) void c.loadSubscriptionFromServer(orgId, slug);
      });
    }
    if (fresh) {
      updateStoredVersions(versions);
      return;
    }
    // A page that draws what you hold from its own load (the plans, a piece,
    // a portal's sales page) reads it again; every other page asks nothing.
    if (stale.has('library') || stale.has('subscription')) void invalidate('cache:standing');
    void readCopy().then((orgCopy) => {
      const parts: OrgSetName[] = [];
      if (orgCopy.has(data.org.id, 'catalogue')) {
        if (stale.has('content') || stale.has('topics')) parts.push('catalogue');
        if (stale.has('library') || stale.has('subscription')) parts.push('standing');
        // What you have under way and your portals move with your library.
        if (stale.has('library')) parts.push('activity');
      }
      if (parts.length === 0) {
        updateStoredVersions(versions);
        return;
      }
      void orgCopy
        .refresh({ id: data.org.id, slug: data.org.slug }, parts)
        .then((ok) => {
          if (ok) updateStoredVersions(versions);
        });
    });
  }

  // Reactive staleness check — runs on mount AND whenever data.versions changes.
  // data.versions is streamed (a Promise) so we resolve it before checking.
  // Guard with `browser` since $effect runs during SSR in Svelte 5.
  $effect(() => {
    if (!browser) return;
    // Track data.versions as reactive dependency (promise reference changes on invalidation)
    const versionsRef = data.versions;
    void Promise.resolve(versionsRef).then((versions) => applyVersions(versions ?? {}, true));
  });

  // When the copy was last checked against the server's versions: the frame's
  // load on arrival counts as a check (its versions are read with it).
  let lastVersionCheck = 0;
  /** A tab return checks at most once a minute (a quick switch away and back). */
  const TAB_RETURN_CHECK_GAP_MS = 60_000;
  /** A move checks once five minutes have passed since the last check (owner, 2026-12-16). */
  const MOVE_CHECK_GAP_MS = 5 * 60_000;

  /**
   * The check's own small read (Codex-4mxee.10.9): the versions alone, from
   * KV, with no worker call. It used to re-run the whole org layout (the
   * org's info, the inside check, the plans and the versions) on every tab
   * return. Offline or down, it fails quietly: the copy stays, and the next
   * return or move asks again.
   */
  function checkVersions() {
    lastVersionCheck = Date.now();
    void readOrgVersionsNow({ orgId: data.org.id, slug: data.org.slug })
      .then((versions) => applyVersions(versions, false))
      .catch(() => {});
  }

  // The next move once five minutes have passed. After the move, never
  // before it: the move itself waits on nothing.
  afterNavigate((navigation) => {
    if (navigation.type === 'enter' || !browser) return;
    if (Date.now() - lastVersionCheck >= MOVE_CHECK_GAP_MS) checkVersions();
  });

  // Sync org background to html element so scrollbar gutter area matches.
  // Without this, the scrollbar track shows the root light background on dark org brands.
  // followLayoutBackground takes the copy again whenever the DOM under it
  // changes: the theme on <html> (a toggle, or PreviewFrame's stamp on a
  // framed page), the editor's preview theme and edits on .org-layout, and a
  // studio/public class flip. This effect re-runs it when the brand or the
  // editor's pending colour changes.
  $effect(() => {
    if (!browser) return;
    void brandBackground;
    void brandEditor.pending?.backgroundColor;
    const layout = document.querySelector<HTMLElement>('.org-layout');
    if (!layout) return;
    return followLayoutBackground(layout);
  });

  onMount(() => {
    /*
      The version check (Codex-kgrdp.6, reworked for Codex-4mxee.10.9).

      It runs on a return to the tab, at most once a minute, and on the next
      move once five minutes have passed (`afterNavigate` above). There is no
      timer and no poll (the owner's rule): an open tab nobody returns to or
      moves in asks nothing, ever. Each check is its own small read of the
      versions (`checkVersions`), not a re-run of the whole frame, and only a
      set whose version moved is read again (`applyVersions`).

      Kgrdp.6's reasoning still holds: KV reads and worker calls are BILLED,
      so a check costs one request to this app and a handful of KV reads, and
      a purchase or subscription change made on THIS device never waited for a
      check: those paths refresh their collections directly.
    */
    lastVersionCheck = Date.now();
    function handleVisibility() {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastVersionCheck >= TAB_RETURN_CHECK_GAP_MS) checkVersions();
    }
    document.addEventListener('visibilitychange', handleVisibility);

    // Fetch following status client-side and hydrate the store — but
    // only when we don't already have a value cached in localStorage.
    // This saves a network request on every return visit. Cross-device
    // "followed on another device" drift is accepted as a trade-off;
    // the store is optimistically-updated on every click so discrepancy
    // only persists until the next click or manual unfollow/follow.
    if (data.user && !followingStore.has(data.org.id)) {
      getFollowingStatus(data.org.id)
        .then((following) => { followingStore.hydrate(data.org.id, following); })
        .catch(() => { /* Graceful — store keeps localStorage value or defaults to false */ });
    }

    // Hydrate subscription collection from server only when we don't
    // have a cached entry for this org. The version-staleness $effect
    // (watching data.versions above) fires loadSubscriptionFromServer
    // when the server bumps the subscription version (webhook: purchase,
    // cancellation, tier change), so we don't need a belt-and-suspenders
    // fetch on every mount.
    let left = false;
    if (data.user) {
      const { id: orgId, slug } = data.org;
      void readCollections().then((c) => {
        if (!c.subscriptionCollection?.state.has(orgId)) void c.loadSubscriptionFromServer(orgId, slug);
      });
    }

    // Activate progress sync on org subdomain — content is watched here,
    // so the 30s flush, visibility handler, and beforeunload beacon are needed.
    if (data.user?.id) {
      const userId = data.user.id;
      progressSync ??= import('$lib/collections/progress-sync');
      void progressSync.then((sync) => {
        if (!left) sync.initProgressSync(userId);
      });
    }

    // Codex-cijzb · WP-1.4 — live edit → preview applier. When THIS page is the
    // framed preview inside /studio/brand, brand edits pushed from the studio
    // apply here instantly (no reload). Inert on a normal standalone visit — the
    // embedded-only guard lives inside initBrandPreviewBridge, so a real visitor
    // adds no listener.
    const teardownBrandPreview = initBrandPreviewBridge();

    return () => {
      left = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void progressSync?.then((sync) => sync.cleanupProgressSync());
      teardownBrandPreview();
    };
  });

  // SvelteKit navigation guard — flush unsynced playback progress so server
  // loads see it immediately. The brand editor moved to its own /studio/brand
  // workspace (Codex-cijzb), which owns its own unsaved-changes guard; the
  // retired `?brandEditor` overlay (activation + dynamic BrandEditorMount) no
  // longer lives here. Public branding injection above is untouched.
  // Only someone signed in has progress to flush, so only then is it read.
  beforeNavigate(() => {
    void progressSync?.then((sync) => sync.forceSync());
  });
</script>

<svelte:head>
  <!-- Add to Home Screen installs the org, by its own name (Codex-4mxee.10.5). -->
  <link rel="manifest" href={ORG_MANIFEST_PATH} />
  <link rel="apple-touch-icon" href={ORG_APP_ICON_PATH} />
  {#if data.org?.name}<meta name="apple-mobile-web-app-title" content={data.org.name} />{/if}
  {#if googleFontsUrl}
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
    <link rel="stylesheet" href={googleFontsUrl} />
  {/if}
  {#if cardStylesheet}
    <link rel="stylesheet" href={cardStylesheet} />
  {/if}
  {#each lookSheets as sheet (sheet)}
    <link rel="stylesheet" href={sheet} />
  {/each}
</svelte:head>

<div
  class="org-layout"
  class:org-layout--studio={isStudio}
  class:org-layout--kit-gallery={isKitGallery}
  class:org-layout--landing={isLanding}
  data-org-brand={brandInputAttributes['data-org-brand'] ? '' : undefined}
  data-org-bg={brandInputAttributes['data-org-bg'] ? '' : undefined}
  data-hero-shader-active={shaderActive && !look ? '' : undefined}
  data-frame={framed ? 'inside' : visiting ? 'visit' : undefined}
  data-look={look ? 'drawn' : undefined}
  data-front={drawnFront ? '' : undefined}
  data-land={look?.landOf?.(page.route.id)}
  data-ground={look?.groundOf?.(page.route.id, page.data)}
  data-up-next={upNextBeside ? '' : undefined}
  data-sidebar-wide={sidebarFold.wide ? 'fold' : 'open'}
  data-sidebar-narrow={sidebarFold.narrow ? 'fold' : 'open'}
  style:--brand-color={brandInputVars['--brand-color']}
  style:--brand-secondary={brandInputVars['--brand-secondary']}
  style:--brand-accent={brandInputVars['--brand-accent']}
  style:--brand-bg={brandInputVars['--brand-bg']}
  style:--brand-color-dark={brandInputVars['--brand-color-dark']}
  style:--brand-secondary-dark={brandInputVars['--brand-secondary-dark']}
  style:--brand-accent-dark={brandInputVars['--brand-accent-dark']}
  style:--brand-bg-dark={brandInputVars['--brand-bg-dark']}
  style:--brand-ground-y={brandInputVars['--brand-ground-y']}
  style:--brand-ground-dark-y={brandInputVars['--brand-ground-dark-y']}
  style:--brand-density={brandInputVars['--brand-density']}
  style:--brand-radius={brandInputVars['--brand-radius']}
  style:--brand-font-body={brandInputVars['--brand-font-body']}
  style:--brand-font-heading={brandInputVars['--brand-font-heading']}
  style:--brand-shader-logo-url={brandInputVars['--brand-shader-logo-url']}
  style={serverTokenOverrideStyle}
>
  <!-- The page-load bar, mounted HERE so it inherits this element's brand remap
       of `--color-interactive` (dark: `--brand-color-dark` first). The root
       layout's bar stands down while this one is mounted (Codex-451j0). A
       direct child, outside `.org-main`, so the `page-content` view transition
       never snapshots it; this element sets no transform, filter or z-index, so
       `position: fixed` still pins it to the viewport above all chrome. -->
  <NavigationProgress placement="brand" />
  <!-- Still in the studio: there it sits behind an 80% cover and a 60px blur,
       where its motion buys nothing and every frame is a full-viewport render.
       `tone`: it reports what it draws to a page kit's live veil (03 X54).
       `publishFrames`: it hands each frame to the page's shader windows. -->
  {#if !isFront && !look}
    <ShaderHero class="shader-hero--fullpage" still={isStudio} tone publishFrames />
  {/if}
  {#each drawnFrame as frame (frame.Start)}
    <frame.Start
      org={data.org}
      user={data.user}
      portals={data.yourPortals}
      plans={data.subscriptionContext}
      membership={data.enableSubscriptions}
      fold={sidebarFold}
      onFoldChange={changeSidebarFold}
      onSearch={() => setShown('search', true)}
      menuOpen={shown.you}
      onMenuChange={(next) => setShown('you', next)}
      onleave={leaveMenu}
      {covered}
    />
  {/each}
  {#if !isStudio && !isFront && todaysFrame}
    <SidebarRail
      variant="org"
      user={data.user}
      org={previewOrg}
      onSearchClick={() => setShown('search', true)}
      {inside}
      orgId={data.org.id}
      portals={data.yourPortals}
      fold={sidebarFold}
      onFoldChange={changeSidebarFold}
    />
  {/if}

  {#if inside && todaysFrame}
    <!-- The phone's top bar (below lg): the org's name and You. -->
    {#if !covered}
      <FrameTopBar org={previewOrg} user={data.user} orgId={data.org.id} />
    {/if}
  {/if}

  <main
    id="main-content"
    class="org-main"
    class:org-main--studio={isStudio}
    class:org-main--front={bare || visiting}
    class:org-main--cover={salesPage}
    data-leaving={leaving && !arriving ? '' : undefined}
    data-arriving={arriving && !ownMoves() ? '' : undefined}
    onanimationend={arrived}
  >
    <!-- Inside the org a failed payment is the dot on You and the calm lines
         (Codex-4mxee.10.7, home-you U2, owner): the banner stays for
         everyone else here, and on the Revelations pages. -->
    {#if !inside}
      <HealthBanner />
    {/if}
    {@render children()}
  </main>

  <!-- Visitors keep the org footer; inside the org it is hidden, as H
       (owner, 2026-12-16: "Hide it inside, as H"). -->
  {#if showsOrgFooter({ studio: isStudio, inside }) && !bare && !visiting}
    <footer class="org-footer">
      <div class="footer-inner">
        <p class="powered-by">
          {m.footer_powered_by({ platform: m.footer_powered_by_platform() })}
        </p>
        <nav class="footer-links">
          <a href={platformAboutUrl}>{m.footer_about()}</a>
          <a href={platformTermsUrl}>{m.footer_terms()}</a>
          <a href={platformPrivacyUrl}>{m.footer_privacy()}</a>
        </nav>
        <p class="copyright">&copy; {new Date().getFullYear()} {PLATFORM_NAME}. All rights reserved.</p>
      </div>
    </footer>
  {/if}

  {#each drawnFront ? [] : drawnFrame as frame (frame.End)}
    <frame.End
      orgId={data.org.id}
      onSearch={() => setShown('search', true)}
      {covered}
      membership={data.enableSubscriptions}
      signedIn={!!data.user}
    />
  {/each}
  {#if inside && todaysFrame}
    <!-- The desktop's action bar, at the foot of the main panel (md up):
         the place's tools, Now playing, Search. -->
    <ActionBar onSearchClick={() => setShown('search', true)} search={!covered} />
  {/if}

  {#if !isStudio}
    {#if !covered && !isFront && todaysFrame}
      <MobileBottomNav
        variant="org"
        onSearchClick={() => setShown('search', true)}
        onMoreClick={() => setShown('you', true)}
        {inside}
        orgId={data.org.id}
      />
    {/if}
    {#if todaysFrame}
      <MobileBottomSheet
        bind:open={() => shown.you, (next) => setShown('you', next)}
        variant="org"
        user={data.user}
        onleave={noteLeavingStep}
      />
    {/if}
    {#if drawnSales}
      <!-- A portal's drawn sales page is the whole window, and it only sells:
           no Search on it, so no key brings today's over it. -->
    {:else if inside || drawnFrame[0]?.searchMotion}
      <!-- Someone inside gets the search screen (Codex-4mxee.7.1), and a
           visitor in a look's frame the look's; everyone else keeps the
           command popover. Its code is read in the background
           (Codex-4mxee.10.18 step 6): the host. -->
      <SearchScreenHost
        org={{ id: data.org.id, slug: data.org.slug, name: data.org.name }}
        bind:open={() => shown.search, (next) => setShown('search', next)}
        onleave={noteLeavingStep}
        motion={drawnFrame[0]?.searchMotion}
      />
    {:else}
      <CommandPaletteSearch
        scope="org"
        orgSlug={data.org.slug}
        bind:open={() => shown.search, (next) => setShown('search', next)}
        onleave={noteLeavingStep}
      />
    {/if}
  {/if}
  {#if !isStudio}
    <!-- The one player (Codex-4mxee.8.1): in the layout, so it carries on
         as you move about. Inside the brand scope, so it wears the brand. -->
    <!-- Bare by the space and not by the page: a visitor's next page may be
         today's, and what plays goes on through it. -->
    <GlobalPlayer inside={framed} {covered} bare={shownLook(data.org) === 'drawn'} drawn={look?.Player} />
    <!-- On a phone a card opens its page as a peek (Codex-4mxee.9.1). -->
    <!-- On a desktop a card opens into its page, and a portal's inside is
         there at the press (Codex-4mxee.10.18). What it holds is today's page,
         so a space with a look has a plain move. -->
    {#if inside && !look}
      <PieceHoldHost frame={data} />
    {/if}
    <PiecePeekHost loadPage={readPiecePage}>
      {#snippet piece(PiecePage, pieceData)}
        <PiecePage data={pieceData as PiecePageData} form={null} />
      {/snippet}
    </PiecePeekHost>
  {/if}
  <!-- The page's one floating banner where the dock isn't showing it (desktop,
       the studio). Inside the brand scope, so it wears the org's brand. -->
  <DockBannerHost />
</div>

<style>
  .org-layout {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background-color: var(--color-background);
    color: var(--color-text);
  }

  .org-layout--studio {
    background-color: transparent;
  }

  /* Non-landing pages: blur the shader canvas directly via CSS filter.
     backdrop-filter doesn't reliably composite against WebGL canvases
     when view-transition-name creates a stacking context on org-main. */
  .org-layout:not(.org-layout--landing) :global(.shader-hero--fullpage) {
    filter: blur(var(--_shader-blur, var(--blur-2xl)));
  }

  /* Full-page shader background — fixed behind all content */
  :global(.shader-hero--fullpage) {
    position: fixed !important;
    inset: 0 !important;
    z-index: 0 !important;
    pointer-events: none !important;
  }

  :global(.shader-hero--fullpage canvas) {
    pointer-events: auto;
  }


  .org-main {
    flex: 1;
    margin-left: var(--space-16);
    view-transition-name: page-content;
    /* The page-load bar runs along the place's top (NavigationProgress). */
    anchor-name: --place;
    background: color-mix(in srgb, var(--color-background) 80%, transparent);
    /* Lift org-main above .org-footer's backdrop-filter stacking context so
       fixed-positioned descendants (the back-to-top button) can paint over
       the footer when they overlap. Without this, the footer's stacking context
       traps the fixed child regardless of its internal z-index. */
    position: relative;
    z-index: 1;
  }

  .org-main--cover {
    z-index: calc(var(--z-fixed) + 5);
  }

  /* A move between places (Codex-4mxee.10.18; prototype H, M1 section 3):
     the new place fades in once it is drawn, and the old one dims a little
     from the press while it loads. The two are never set together (the
     script decides which one wins). What fades is the place's content,
     over the place's own ground: fading the ground too would show the org's
     shader, which keeps drawing behind a plain page. The fades take the
     motion tokens, so under Reduce Motion they are over at once, as every
     fade here. */
  .org-main[data-arriving] > :global(*) {
    animation: arrive var(--duration-fade) var(--ease-fade);
  }

  .org-main[data-leaving] > :global(*) {
    animation: leave var(--duration-fade) var(--ease-fade) forwards;
  }

  @keyframes arrive {
    from {
      opacity: 0;
    }
  }

  @keyframes leave {
    to {
      opacity: var(--opacity-80);
    }
  }

  .org-main--studio {
    margin-left: 0;
  }

  /* THE FRAME'S SIDEBAR WIDTH (Codex-4mxee.4.2), for someone inside: open
     (240px) from 1280, folded to icons (64px) from 1024 to 1279, unless the
     sidebar
     remembers otherwise for that band (its cookie, read on the server, so
     this is right in the first HTML). The sidebar takes its width from here
     and the page column beside it moves in step, on the settle spring. Below
     1024 someone inside has the phone's dock instead (the owner, 2026-12-13;
     prototype H's 64rem), so the frame switches at lg, not md. */
  .org-layout[data-frame='inside'] {
    /* The phone's top bar (FrameTopBar), below lg; a page's own pinned row
       sits under it. */
    --frame-top-h: calc(var(--space-12) + var(--space-2));
    --frame-sidebar: var(--app-sidebar-width-expanded);
    /* Folded, the rail takes the real app's density-1 64px as its floor
       (prototype H, kit/side.css drail=bare): a density below 1 would
       shrink it under its own 44px rows. */
    --frame-sidebar-folded: max(4rem, var(--app-sidebar-width));
  }

  @media (--breakpoint-lg) and (--below-xl) {
    .org-layout[data-frame='inside'][data-sidebar-narrow='fold'] {
      --frame-sidebar: var(--frame-sidebar-folded);
    }
  }

  @media (--breakpoint-xl) {
    .org-layout[data-frame='inside'][data-sidebar-wide='fold'] {
      --frame-sidebar: var(--frame-sidebar-folded);
    }
  }

  .org-layout[data-frame='inside'] .org-main:not(.org-main--studio),
  .org-layout[data-frame='inside'] .org-footer {
    margin-left: var(--frame-sidebar);
    transition: margin-left var(--duration-settle) var(--ease-settle);
  }

  /* Up next beside the page (from 1280): room for it at the right edge. */
  @media (--breakpoint-xl) {
    .org-layout[data-frame='inside'][data-up-next] .org-main:not(.org-main--studio),
    .org-layout[data-frame='inside'][data-up-next] .org-footer {
      margin-right: var(--container-drawer);
    }
  }

  /* Inside, the page's ground is plain (prototype H): the org's shader is
     for the windows that show it (the welcome's ink), not a wash behind
     every page. It keeps drawing, for those windows. */
  .org-layout[data-frame='inside'] .org-main:not(.org-main--studio),
  .org-layout[data-frame='inside'] .org-footer {
    background: var(--color-background);
  }

  /* Room under the page for the action bar (lg up; below lg the dock's
     clearance applies): one hand's place, its rim and its gap off the
     bottom. (No `html:has()` scroll padding: a `:has()` on the root re-matches
     the whole page on every change under it, the cost this layout's
     atmosphere rules already avoid.) */
  @media (--breakpoint-lg) {
    .org-layout[data-frame='inside'] .org-main:not(.org-main--studio) {
      padding-bottom: calc(var(--tap-target-min) + var(--space-12));
    }
  }

  /* The Front (Codex-4mxee.12.1): the whole width, on its own ground, with
     no rail beside it and no dock under it. */
  .org-main--front {
    margin-left: 0;
    background: var(--color-background);
  }

  /* A sales page with a "Moving background" section (landing-builder 03
     §5.1): for the life of that page, clear the stack above the org's shader
     so the section's own veil sits on the shader itself. The kit clears its
     root and keeps every other section opaque (`kit/styles/surfaces.css`). A
     Style that asks for a hazy background takes a third of the blur, and one
     that asks for a sharp background lifts it.
     Never in the studio but for the page kit's gallery, which stands in for a
     live page (Codex-61zsk.21). The page editor draws a page, and a
     thumbnail of it per Style, inside this root; with the rule live, every
     page added or taken away under it (a tab's thumbnails, a gallery's
     previews) had the browser re-match `:has()` here and restyle the WHOLE
     page: 150-250ms of each Page-tab switch on a long page. The gate is two
     classes and comes BEFORE the `:has()`: a compound that fails first never
     reaches it, so nothing below the root is watched. A `:has()` in the gate
     would itself mark the root as one to re-match. */
  .org-layout[data-hero-shader-active]:is(:not(.org-layout--studio), .org-layout--kit-gallery):has(
      :global(.lp[data-lp-atmosphere])
    )
    .org-main {
    background: transparent;
  }

  .org-layout[data-hero-shader-active]:is(:not(.org-layout--studio), .org-layout--kit-gallery):has(
      :global(.lp[data-lp-atmosphere='hazy'])
    ) {
    --_shader-blur: var(--blur-xl);
  }

  .org-layout[data-hero-shader-active]:is(:not(.org-layout--studio), .org-layout--kit-gallery):has(
      :global(.lp[data-lp-atmosphere='sharp'])
    )
    :global(.shader-hero--fullpage) {
    filter: none;
  }

  /* Blurred, the canvas fades out toward the window's edges: the blur averages
     in the transparent pixels beyond its box, so within twice the radius of an
     edge the page's background shows through, a pale frame the cleared stack
     puts in plain view. So on such a page the canvas runs twice the radius
     past every edge (0.977 opaque at the window's edge), drawn from the SAME
     drawing buffer: ShaderHero sizes that from its box, which stays the
     window, so the frame the GPU renders each tick and its mobile resolution
     cap are unchanged. `cover` keeps the shader's aspect; its crop is off
     screen. The reset caps a canvas at `max-width: 100%`. */
  .org-layout[data-hero-shader-active]:not(.org-layout--landing):is(:not(.org-layout--studio), .org-layout--kit-gallery):has(:global(.lp[data-lp-atmosphere]:not([data-lp-atmosphere='sharp'])))
    :global(.shader-hero--fullpage) {
    overflow: visible;
  }

  .org-layout[data-hero-shader-active]:not(.org-layout--landing):is(:not(.org-layout--studio), .org-layout--kit-gallery):has(:global(.lp[data-lp-atmosphere]:not([data-lp-atmosphere='sharp'])))
    :global(.shader-hero--fullpage canvas) {
    width: calc(100% + 4 * var(--_shader-blur, var(--blur-2xl)));
    max-width: none;
    height: calc(100% + 4 * var(--_shader-blur, var(--blur-2xl)));
    margin: calc(-2 * var(--_shader-blur, var(--blur-2xl)));
    object-fit: cover;
  }


  @media (--below-md) {
    .org-main {
      margin-left: 0;
      padding-bottom: var(--space-20);
    }

    .org-main--studio,
    .org-main--front {
      padding-bottom: 0;
    }

    /* The page ends above that clearance, so it keeps its usual cover: the
       shader is seen through the page's own veil, never raw below it. */
    .org-layout[data-hero-shader-active]:is(:not(.org-layout--studio), .org-layout--kit-gallery):has(
        :global(.lp[data-lp-atmosphere])
      )
      .org-main {
      background: linear-gradient(color-mix(in srgb, var(--color-background) 80%, transparent) 0 0)
        bottom / 100% var(--space-20) no-repeat;
    }
  }

  .org-footer {
    position: relative;
    border-top: var(--border-width) var(--border-style) var(--color-border);
    background: color-mix(in srgb, var(--color-surface) 60%, transparent);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    padding: var(--space-8) var(--space-4);
    margin-left: var(--space-16);
  }

  @media (--below-md) {
    .org-footer {
      margin-left: 0;
    }
  }

  @media (--breakpoint-lg) {
    .org-layout[data-frame='inside'] {
      --frame-top-h: 0px;
    }
  }

  /* Someone inside has the phone's dock to 1023px: no sidebar beside the
     page, and the dock's clearance under it. */
  @media (--below-lg) {
    .org-layout[data-frame='inside'] .org-main:not(.org-main--studio),
    .org-layout[data-frame='inside'] .org-footer {
      margin-left: 0;
    }

    .org-layout[data-frame='inside'] .org-main:not(.org-main--studio) {
      padding-bottom: var(--space-20);
    }
  }

  .footer-inner {
    max-width: var(--container-max);
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-4);
    text-align: center;
  }

  @media (--breakpoint-md) {
    .footer-inner {
      flex-direction: row;
      justify-content: space-between;
      text-align: left;
    }
  }

  .powered-by {
    font-size: var(--text-sm);
    color: var(--color-text-tertiary);
  }

  .footer-links {
    display: flex;
    gap: var(--space-4);
  }

  .footer-links a {
    font-size: var(--text-sm);
    color: var(--color-text-tertiary);
    transition: var(--transition-colors);
  }

  .footer-links a:hover {
    color: var(--color-text);
  }

  .copyright {
    font-size: var(--text-xs);
    color: var(--color-text-tertiary);
  }
</style>
