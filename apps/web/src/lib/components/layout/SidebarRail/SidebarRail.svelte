<script lang="ts">
	import { AUTH_ROLES } from '@codex/constants';
	import { MediaQuery } from 'svelte/reactivity';
	import type { LayoutUser, LayoutOrganization } from '$lib/types';
	import { page } from '$app/state';
	import { markedUrl } from '../marked-url';
	import {
		PLATFORM_RAIL_NAV,
		getOrgInsideNav,
		getOrgRailNav,
		isPlaceCurrent,
	} from '$lib/config/navigation';
	import {
		SearchIcon,
		LayoutDashboardIcon,
		PanelLeftIcon,
		PinIcon,
	} from '$lib/components/ui/Icon';
	import { useStudioAccess } from '$lib/utils/studio-access.svelte';
	import { getInitials } from '$lib/utils/format';
	import SidebarRailItem from './SidebarRailItem.svelte';
	import SidebarRailUserSection from './SidebarRailUserSection.svelte';
	import SidebarRailPortals from './SidebarRailPortals.svelte';
	import SidebarRailHistory from './SidebarRailHistory.svelte';
	import {
		DEFAULT_SIDEBAR_FOLD,
		type SidebarFold,
		withBandFolded,
	} from './sidebar-fold';
	import type { SidebarPortal } from './sidebar-lists';
	import ThemeToggle from '$lib/components/ui/ThemeToggle/ThemeToggle.svelte';
	import * as m from '$paraglide/messages';

	interface Props {
		variant: 'platform' | 'org';
		user: LayoutUser | null;
		org?: LayoutOrganization;
		onSearchClick?: () => void;
		/**
		 * Someone inside the org (Codex-4mxee.4.2): the frame's sidebar. Its
		 * places, Your portals, History; it folds to icons and remembers that,
		 * opens over the page under a resting pointer, and can be kept open.
		 * Everyone else keeps the rail as it was.
		 */
		inside?: boolean;
		/** The org's id, for History (inside only). */
		orgId?: string;
		/** Your portals, streamed by the org layout (inside only). */
		portals?: Promise<SidebarPortal[] | null>;
		/** What it remembers: folded or open, per width band (inside only). */
		fold?: SidebarFold;
		onFoldChange?: (fold: SidebarFold) => void;
	}

	const {
		variant,
		user,
		org,
		onSearchClick,
		inside = false,
		orgId,
		portals,
		fold = DEFAULT_SIDEBAR_FOLD,
		onFoldChange,
	}: Props = $props();

	// --breakpoint-xl (tokens/breakpoints.css): the wide band, open by default.
	const wide = new MediaQuery('(min-width: 80rem)', false);
	// Where the sidebar shows: --breakpoint-md for everyone else's rail, and
	// --breakpoint-lg for someone inside (the frame switches at 1024px; the
	// owner, 2026-12-13).
	const fromMd = new MediaQuery('(min-width: 48rem)', false);
	const fromLg = new MediaQuery('(min-width: 64rem)', false);
	const shown = $derived(inside ? fromLg.current : fromMd.current);
	/** Folded to icons where you are now (inside only). */
	const folded = $derived(inside && (wide.current ? fold.wide : fold.narrow));

	// ── Hover-expand logic ────────────────────────────────────────────
	// JS-driven (not CSS :hover) for instant collapse + delayed expand.
	// Inside, `expanded` is the sidebar opened OVER the page: only a folded
	// one opens that way, as a pointer rests on it (or the keyboard enters it).
	let expandTimer: ReturnType<typeof setTimeout> | null = null;
	let expanded = $state(false);

	// A client-only mark: the sidebar is hydrated and its handlers live (an
	// end-to-end test waits for it before pressing anything).
	let ready = $state(false);
	$effect(() => {
		ready = true;
	});

	function handleMouseEnter() {
		if (inside && !folded) return;
		expandTimer = setTimeout(() => {
			expanded = true;
		}, 200);
	}

	/** Fold or open the band you are in, and remember it. */
	function setFolded(next: boolean) {
		if (expandTimer) {
			clearTimeout(expandTimer);
			expandTimer = null;
		}
		expanded = false;
		onFoldChange?.(withBandFolded(fold, wide.current ? 'wide' : 'narrow', next));
	}

	const foldLabel = $derived(
		!folded
			? m.frame_fold_sidebar()
			: expanded
				? m.frame_keep_sidebar_open()
				: m.frame_open_sidebar()
	);

	// The keyboard opens a folded sidebar over the page as focus enters it,
	// so its words show; it folds back as focus leaves (unless a pointer is
	// resting on it).
	function handleFocusIn(e: FocusEvent) {
		if (!inside || !folded) return;
		if (e.target instanceof Element && e.target.matches(':focus-visible')) expanded = true;
	}

	function handleFocusOut(e: FocusEvent & { currentTarget: HTMLElement }) {
		if (!inside) return;
		const nav = e.currentTarget;
		if (e.relatedTarget instanceof Node && nav.contains(e.relatedTarget)) return;
		if (!nav.matches(':hover')) expanded = false;
	}

	/** `[` folds and opens (as Linear's); Escape closes it over the page. */
	function handleWindowKeydown(e: KeyboardEvent) {
		if (!inside || !shown) return;
		if (e.key === 'Escape') {
			if (expanded) expanded = false;
			return;
		}
		if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey) return;
		const t = e.target;
		if (
			t instanceof HTMLElement &&
			(t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
		) {
			return;
		}
		e.preventDefault();
		setFolded(!folded);
	}

	function handleMouseLeave() {
		if (expandTimer) {
			clearTimeout(expandTimer);
			expandTimer = null;
		}
		expanded = false;
	}

	// ── Keyboard navigation (WCAG 2.1) ─────────────────────────────────
	// Arrow keys move focus between focusable elements within the rail's
	// nav landmark. Tab still works for forward-only navigation; arrows
	// add the bidirectional shortcut expected of a list-style menu.
	function handleNavKeydown(e: KeyboardEvent) {
		if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
		const nav = e.currentTarget as HTMLElement;
		const focusables = Array.from(
			nav.querySelectorAll<HTMLElement>('a, button, [tabindex]')
		).filter(
			(el) => !el.hasAttribute('disabled') && el.tabIndex >= 0
		);
		if (focusables.length === 0) return;
		const currentIdx = focusables.findIndex((el) => el === document.activeElement);
		if (currentIdx === -1) return;

		e.preventDefault();
		let nextIdx: number;
		switch (e.key) {
			case 'ArrowDown':
				nextIdx = (currentIdx + 1) % focusables.length;
				break;
			case 'ArrowUp':
				nextIdx = (currentIdx - 1 + focusables.length) % focusables.length;
				break;
			case 'Home':
				nextIdx = 0;
				break;
			case 'End':
				nextIdx = focusables.length - 1;
				break;
			default:
				return;
		}
		focusables[nextIdx].focus();
	}

	// ── Derived nav items ─────────────────────────────────────────────
	const navItems = $derived(
		variant === 'platform'
			? PLATFORM_RAIL_NAV
			: inside
				? getOrgInsideNav()
				: getOrgRailNav()
	);

	// From the press, not the load (`marked-url.ts`).
	function isActive(link: { href: string; match?: string | readonly string[] }): boolean {
		const pathname = markedUrl().pathname;
		if (inside) return isPlaceCurrent(link, pathname);
		const { href } = link;
		if (href === '/') return pathname === '/';
		return pathname.startsWith(href);
	}

	/** Inside, the words are always drawn; folded, the rail's width hides them. */
	const showWords = $derived(expanded || inside);

	// ── Platform support (Codex-2hxff.28) ─────────────────────────────
	const showSupport = $derived(
		variant === 'platform' && user?.role === AUTH_ROLES.PLATFORM_OWNER
	);

	// ── Studio access ─────────────────────────────────────────────
	const studioAccess = useStudioAccess(() => ({ user, url: page.url }));
	const canAccessStudio = $derived(studioAccess.canAccessStudio);
	const studioHref = $derived(studioAccess.studioHref);

	// ── Org logo initials fallback ────────────────────────────────────
	// Up to 2 uppercase letters derived from the org name. Rendered in a
	// neutral circle when `org.logoUrl` is null so there's no blank gap.
	const orgInitials = $derived(getInitials(org?.name));
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<!--
  svelte-ignore a11y_no_noninteractive_element_interactions
  The keydown handler implements WCAG-compliant arrow-key roving focus
  between rail items — it augments Tab navigation, not replaces it.
-->
<nav
	class="sidebar-rail"
	data-expanded={expanded}
	data-inside={inside ? '' : undefined}
	data-ready={ready ? '' : undefined}
	aria-label={variant === 'platform' ? 'Main navigation' : 'Organization navigation'}
	onmouseenter={handleMouseEnter}
	onmouseleave={handleMouseLeave}
	onkeydown={handleNavKeydown}
	onfocusin={handleFocusIn}
	onfocusout={handleFocusOut}
>
	<!-- Logo section -->
	<div class="rail-logo">
		{#if variant === 'platform'}
			<a href="/" class="rail-logo__link" aria-label="Home">
				<span class="rail-logo__wordmark">codex</span>
			</a>
		{:else if org}
			<a href="/" class="rail-logo__link" aria-label="{org.name} home">
				{#if org.logoUrl}
					<img src={org.logoUrl} alt={org.name} class="rail-logo__image" />
				{:else}
					<span class="rail-logo__initial" aria-hidden="true">{orgInitials}</span>
					<span class="sr-only">{org.name}</span>
				{/if}
				<span class="rail-logo__name">{org.name}</span>
			</a>
		{/if}
		{#if inside}
			<!-- Open: folds it. Folded and open over the page: keeps it open (the
			     pin). Folded: opens it; where a pointer can rest on the rail it
			     needs no button, so CSS hides it there (owner, 30 November). -->
			<button
				type="button"
				class="rail-fold"
				data-pin={folded && expanded ? '' : undefined}
				onclick={() => setFolded(!folded)}
				aria-label={foldLabel}
				aria-expanded={!folded}
				aria-keyshortcuts="["
				title="{foldLabel}  ["
			>
				{#if folded && expanded}
					<PinIcon />
				{:else}
					<PanelLeftIcon />
				{/if}
			</button>
		{/if}
	</div>

	<!-- Search button — prominent, top of sidebar. Inside, it looks through
	     everything; the action bar's looks through where you are. -->
	<button
		type="button"
		class="rail-search-btn"
		onclick={() => onSearchClick?.()}
		aria-label={inside ? m.frame_search_everything() : m.sidebar_search()}
	>
		<SearchIcon />
		{#if showWords}
			<span class="rail-search-btn__label">
				{inside ? m.frame_search_everything() : m.sidebar_search()}
			</span>
			{#if !inside}
				<kbd class="rail-search-btn__kbd">&#8984;K</kbd>
			{/if}
		{/if}
	</button>

	{#if !inside}
		<!-- Divider -->
		<div class="rail-divider"></div>
	{/if}

	<!-- Nav items -->
	<div class="rail-nav">
		{#each navItems as link, i (link.href)}
			<SidebarRailItem
				href={link.href}
				label={link.label}
				icon={link.icon}
				active={isActive(link)}
				expanded={showWords}
				index={i}
			/>
		{/each}
		<!-- Platform support (/admin), for the platform owner only. The
		     pages 404 for anyone else, so the link would lead nowhere. -->
		{#if showSupport}
			<SidebarRailItem
				href="/admin"
				label={m.support_nav_label()}
				icon="life-buoy"
				active={isActive({ href: '/admin' })}
				{expanded}
				index={navItems.length}
			/>
		{/if}
	</div>

	{#if inside && orgId}
		<!-- Your portals, then History: they give way (History scrolls inside
		     itself) so You and the theme stay at the foot. -->
		<div class="rail-lists">
			{#if portals}
				<SidebarRailPortals {portals} />
			{/if}
			<SidebarRailHistory {orgId} />
		</div>
	{/if}

	<!-- Spacer pushes bottom section down -->
	<div class="rail-spacer"></div>

	<!-- Studio link (creators/admins only) — grouped with user section at bottom -->
	{#if canAccessStudio}
		<div class="rail-divider"></div>
		<a
			href={studioHref}
			class="rail-studio-btn"
			aria-label={m.nav_studio()}
		>
			<LayoutDashboardIcon />
			{#if showWords}
				<span class="rail-studio-btn__label">{m.nav_studio()}</span>
			{/if}
		</a>
	{/if}

	{#if inside}
		<!-- The foot (prototype H, `.sd-foot`): You, then the theme as a
		     button of its own beside it, behind a rule. -->
		<div class="rail-foot">
			<SidebarRailUserSection {user} expanded={showWords} inside {orgId} />
			<div class="rail-foot__theme">
				<ThemeToggle />
			</div>
		</div>
	{:else}
		<!-- Theme toggle -->
		<div class="rail-theme-toggle">
			<ThemeToggle showLabel />
		</div>

		<!-- User section (bottom): You and your settings -->
		<SidebarRailUserSection {user} expanded={showWords} />
	{/if}
</nav>

<style>
	.sidebar-rail {
		/* --app-sidebar-width is the single source of truth for the collapsed
		   rail width — consumed by any component that offsets from it (cinema
		   mode, full-bleed containers). Defined in tokens/layout.css. */
		--rail-width-collapsed: var(--app-sidebar-width);
		--rail-width-expanded: var(--app-sidebar-width-expanded);
		--rail-glass-bg: color-mix(in oklch, var(--color-surface) 75%, transparent);
		--rail-glass-border: color-mix(in oklch, var(--color-border) 50%, transparent);
		/* Nav glyph size, inherited by SidebarRailItem (which falls back to the
		   same token when used standalone). A density-scaled token rather than a
		   literal `size={22}` prop, so glyphs grow with the rail instead of
		   staying pinned while the org's density inflates everything around them.
		   --space-5-5 IS 22px at density 1, so default rendering is unchanged.
		   Row rules derive their inline padding from this to centre the glyph. */
		--rail-glyph: var(--space-5-5);

		position: fixed;
		left: 0;
		top: 0;
		bottom: 0;
		width: var(--rail-width-collapsed);
		z-index: var(--z-fixed);

		display: flex;
		flex-direction: column;
		padding: var(--space-3) 0;
		gap: var(--space-1);

		background-color: var(--color-surface);
		border-right: var(--border-width) var(--border-style) var(--color-border);

		transition:
			width var(--duration-slow) var(--ease-spring),
			background-color var(--duration-normal) var(--ease-default),
			box-shadow var(--duration-normal) var(--ease-default),
			border-radius var(--duration-normal) var(--ease-default);

		view-transition-name: sidebar-nav;
	}

	/* Named only to morph into the studio's sidebar. A topic's move keeps the
	   frame still, so the rail is not pictured apart there, and never shrinks
	   (Codex-4mxee.10.18; prototype H, M1 section 3). A move between places
	   starts no view transition at all (`$lib/motion/place-move`). */
	:global(html[data-topic-move]) .sidebar-rail {
		view-transition-name: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.sidebar-rail {
			transition: background-color var(--duration-normal) var(--ease-default);
		}
	}

	.sidebar-rail[data-expanded='true'] {
		width: var(--rail-width-expanded);
		background: var(--rail-glass-bg);
		backdrop-filter: blur(var(--blur-xl));
		-webkit-backdrop-filter: blur(var(--blur-xl));
		border-right-color: var(--rail-glass-border);
		box-shadow: var(--shadow-xl);
		border-radius: 0 var(--radius-xl) var(--radius-xl) 0;
	}

	@media (--below-md) {
		.sidebar-rail {
			display: none;
		}
	}

	/* Someone inside has the phone's dock to 1023px; the sidebar from 1024px
	   (prototype H's 64rem). */
	@media (--below-lg) {
		.sidebar-rail[data-inside] {
			display: none;
		}
	}

	/* Logo — aligned to same visual center as nav icons */
	.rail-logo {
		padding: var(--space-2);
		margin: 0 var(--space-2);
		min-height: var(--space-12);
		display: flex;
		align-items: center;
	}

	.rail-logo__link {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		text-decoration: none;
		overflow: hidden;
	}

	.rail-logo__wordmark {
		font-family: var(--font-heading);
		font-size: var(--text-lg);
		font-weight: var(--font-bold);
		color: var(--color-text);
		letter-spacing: var(--tracking-tight);
		white-space: nowrap;
	}

	.rail-logo__image {
		height: var(--space-10);
		width: var(--space-10);
		object-fit: contain;
		border-radius: var(--radius-md);
		flex-shrink: 0;
	}

	.rail-logo__initial {
		width: var(--space-10);
		height: var(--space-10);
		display: flex;
		align-items: center;
		justify-content: center;
		background-color: var(--color-surface-secondary);
		color: var(--color-text);
		border: var(--border-width) var(--border-style) var(--color-border);
		border-radius: var(--radius-md);
		font-family: var(--font-sans);
		font-size: var(--text-sm);
		font-weight: var(--font-semibold);
		letter-spacing: var(--tracking-tight);
		flex-shrink: 0;
	}

	.rail-logo__name {
		font-family: var(--font-heading);
		font-size: var(--text-sm);
		font-weight: var(--font-semibold);
		color: var(--color-text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		opacity: 0;
		transition: opacity var(--duration-normal) var(--ease-default);
	}

	.sidebar-rail[data-expanded='true'] .rail-logo__name {
		opacity: 1;
	}

	@media (prefers-reduced-motion: reduce) {
		.rail-logo__name {
			transition: opacity var(--duration-fast) var(--ease-default);
		}
	}

	/* Divider */
	.rail-divider {
		height: var(--border-width);
		background-color: var(--color-border);
		margin: var(--space-2) var(--space-4);
	}

	/* Nav items container */
	.rail-nav {
		display: flex;
		flex-direction: column;
		gap: var(--space-0-5);
	}

	/* Search button — prominent at top */
	.rail-search-btn {
		/* Search reads one step smaller than the nav glyphs by design. */
		--rail-glyph: var(--space-5);

		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding-block: var(--space-2);
		/* Derived, not literal — see the identical rule in SidebarRailItem for
		   why: a literal --space-3 only centres the glyph at density 1. max()
		   guards --app-sidebar-width collapsing to 0px below md, which would
		   otherwise make this negative and drop the declaration. */
		padding-inline: max(
			0px,
			calc((var(--app-sidebar-width) - 2 * var(--space-2) - var(--rail-glyph)) / 2)
		);
		margin: 0 var(--space-2);
		border-radius: var(--radius-md);
		color: var(--color-text-secondary);
		font-size: var(--text-sm);
		font-weight: var(--font-medium);
		transition: background-color var(--duration-fast) var(--ease-default),
			color var(--duration-fast) var(--ease-default);
		background: var(--color-surface-secondary);
		border: var(--border-width) var(--border-style) var(--color-border);
		cursor: pointer;
		white-space: nowrap;
		overflow: hidden;
		min-height: var(--space-10);
		text-align: left;
	}

	/* Glyphs are sized here rather than via a `size` prop so they track density.
	   CSS width/height outrank the SVG's width/height presentation attributes, so
	   this wins over IconBase's default without any prop.
	   `flex-shrink: 0` matters as much as the size: an SVG with a width attribute
	   is still a shrinkable flex item, so before --app-sidebar-width scaled with
	   density the growing padding squeezed the glyph instead of the rail. */
	.rail-search-btn :global(svg),
	.rail-studio-btn :global(svg) {
		flex-shrink: 0;
		/* See SidebarRailItem: reset.css's `max-width: 100%` on svg would cap the
		   width at the content box while height obeys, squashing the glyph. */
		max-width: none;
		width: var(--rail-glyph);
		height: var(--rail-glyph);
	}

	.rail-search-btn:hover {
		background-color: color-mix(in oklch, var(--color-interactive) 12%, transparent);
		border-color: color-mix(in oklch, var(--color-interactive) 25%, transparent);
		color: var(--color-text);
	}

	.rail-search-btn__label {
		flex: 1;
		opacity: 0;
		transform: translateX(calc(-1 * var(--space-1)));
		transition:
			opacity var(--duration-normal) var(--ease-default),
			transform var(--duration-normal) var(--ease-out);
	}

	.sidebar-rail[data-expanded='true'] .rail-search-btn__label {
		opacity: 1;
		transform: translateX(0);
	}

	.rail-search-btn__kbd {
		opacity: 0;
		margin-left: auto;
		padding: var(--space-0-5) var(--space-1-5);
		font-size: var(--text-xs);
		color: var(--color-text-tertiary);
		background: var(--color-surface);
		border: var(--border-width) var(--border-style) var(--color-border);
		border-radius: var(--radius-sm);
		font-family: var(--font-sans);
		transition: opacity var(--duration-normal) var(--ease-default);
	}

	.sidebar-rail[data-expanded='true'] .rail-search-btn__kbd {
		opacity: 1;
	}

	@media (prefers-reduced-motion: reduce) {
		.rail-search-btn__label,
		.rail-search-btn__kbd {
			transition: opacity var(--duration-fast) var(--ease-default);
			transform: none;
		}
	}

	/* Studio link — matches rail-item alignment exactly */
	.rail-studio-btn {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding-block: var(--space-2);
		/* Derived, not literal — see SidebarRailItem for the rationale. */
		padding-inline: max(
			0px,
			calc((var(--app-sidebar-width) - 2 * var(--space-2) - var(--rail-glyph)) / 2)
		);
		margin: 0 var(--space-2);
		border-radius: var(--radius-md);
		color: var(--color-text-secondary);
		font-size: var(--text-sm);
		font-weight: var(--font-medium);
		transition: var(--transition-colors);
		text-decoration: none;
		white-space: nowrap;
		overflow: hidden;
		min-height: var(--space-10);
	}

	.rail-studio-btn:hover {
		background-color: color-mix(in oklch, var(--color-interactive) 12%, transparent);
		color: var(--color-text);
	}

	.rail-studio-btn__label {
		opacity: 0;
		transform: translateX(calc(-1 * var(--space-1)));
		transition:
			opacity var(--duration-normal) var(--ease-default),
			transform var(--duration-normal) var(--ease-out);
	}

	.sidebar-rail[data-expanded='true'] .rail-studio-btn__label {
		opacity: 1;
		transform: translateX(0);
	}

	@media (prefers-reduced-motion: reduce) {
		.rail-studio-btn__label {
			transition: opacity var(--duration-fast) var(--ease-default);
			transform: none;
		}
	}

	/* Theme toggle */
	.rail-theme-toggle {
		margin: 0 var(--space-2);
	}

	/* ThemeToggle is passed `showLabel` so the label can fade in when the rail
	   hover-expands, but that label is ~80px of nowrap text inside a 64px
	   collapsed rail. The toggle's glyph defaulted to flex-shrink: 1, so it lost
	   the space fight to the unshrinkable text and computed to width: 0 — the
	   theme icon was simply invisible in the rail at every density. Pin the glyph
	   and let the label be the thing that overflows (it is clipped until
	   expanded, which is the intended behaviour). */
	.rail-theme-toggle :global(svg) {
		flex-shrink: 0;
		max-width: none;
		width: var(--rail-glyph);
		height: var(--rail-glyph);
	}

	.rail-theme-toggle :global(.theme-toggle__label) {
		opacity: 0;
		transform: translateX(calc(-1 * var(--space-1)));
	}

	.sidebar-rail[data-expanded='true'] .rail-theme-toggle :global(.theme-toggle__label) {
		opacity: 1;
		transform: translateX(0);
	}

	/* Spacer */
	.rail-spacer {
		flex: 1;
	}

	/* ── THE FRAME'S SIDEBAR, for someone inside (Codex-4mxee.4.2) ──────────
	   Its width is the org layout's `--frame-sidebar`: open (240px) or folded
	   to icons (64px), per width band and remembered (sidebar-fold.ts), so the
	   page column beside it moves in step. Folded and opened over the page
	   (`data-expanded`, a resting pointer or the keyboard) it takes the open
	   width without moving the page, in the rail's glass (the rule above).
	   Every look below is read from its OWN width, by a container query, never
	   from a guess at the window: the server cannot know the window, and the
	   first HTML must already be right. */
	.sidebar-rail[data-inside] {
		width: var(--frame-sidebar, var(--rail-width-expanded));
		container: rail / inline-size;
		/* The motion language's settle spring: what opens to you. */
		transition:
			width var(--duration-settle) var(--ease-settle),
			background-color var(--duration-normal) var(--ease-default),
			box-shadow var(--duration-normal) var(--ease-default),
			border-radius var(--duration-normal) var(--ease-default);
	}

	.sidebar-rail[data-inside][data-expanded='true'] {
		width: var(--rail-width-expanded);
		/* Over the action bar at the foot, too. */
		z-index: calc(var(--z-fixed) + 1);
	}

	@media (prefers-reduced-motion: reduce) {
		.sidebar-rail[data-inside] {
			transition: background-color var(--duration-normal) var(--ease-default);
		}
	}

	/* Inside, the words are always there; the folded rail hides them below. */
	.sidebar-rail[data-inside]
		:is(.rail-logo__name, .rail-search-btn__label, .rail-search-btn__kbd, .rail-studio-btn__label),
	.sidebar-rail[data-inside] .rail-nav :global(.rail-item__label),
	.sidebar-rail[data-inside] .rail-theme-toggle :global(.theme-toggle__label) {
		opacity: 1;
		transform: none;
	}

	/* THE FRAME'S LOOK (prototype H: kit/app.css `.ap-nav`, kit/side.css
	   `.sd-*`, drail=bare). The places at the body's size in a hand's 44px
	   row, the org's name in its heading type, the search a field on the
	   page's ground, You and the theme behind a rule at the foot. A density
	   below 1 (MARROW's 0.8) shrinks the scale, so the folded rail, each glyph
	   and the logo take the real app's density-1 size as their floor, as
	   --tap-target-min does. Open, each glyph's inline padding is derived
	   from the folded rail, so it holds its place as the rail folds. */
	.sidebar-rail[data-inside] {
		--rail-folded: max(4rem, var(--app-sidebar-width));
		--rail-glyph-nav: max(1.375rem, var(--space-5-5));
		--rail-glyph: var(--rail-glyph-nav);
		--rail-glyph-s: max(1.25rem, var(--space-5));
		--rail-logo-size: max(2rem, var(--space-8));
		--rail-inset: var(--space-3);
		--rail-glyph-pad: max(
			0px,
			calc((var(--rail-folded) - var(--rail-glyph)) / 2 - var(--rail-inset))
		);
		padding: var(--space-4) var(--rail-inset);
		gap: var(--space-1);
	}

	.sidebar-rail[data-inside] .rail-logo {
		justify-content: space-between;
		gap: var(--space-1);
		min-height: var(--space-11);
		margin: 0;
		padding: 0;
	}

	.sidebar-rail[data-inside] .rail-logo__link {
		min-inline-size: 0;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-2);
	}

	.sidebar-rail[data-inside] .rail-logo__image,
	.sidebar-rail[data-inside] .rail-logo__initial {
		inline-size: var(--rail-logo-size);
		block-size: var(--rail-logo-size);
	}

	.sidebar-rail[data-inside] .rail-logo__name {
		font-family: var(--font-heading);
		font-size: var(--text-lg);
		font-weight: var(--heading-weight, var(--font-semibold));
		color: var(--color-heading);
	}

	.sidebar-rail[data-inside] .rail-search-btn {
		--rail-glyph: var(--rail-glyph-s);
		gap: var(--space-2);
		min-height: var(--space-10);
		margin: var(--space-1) 0 var(--space-2);
		padding-block: 0;
		/* Its smaller glyph centred on the places' glyphs, inside its border. */
		padding-inline: max(
			0px,
			calc(
				var(--rail-glyph-pad) + (var(--rail-glyph-nav) - var(--rail-glyph-s)) / 2 -
					var(--border-width)
			)
		);
		border-color: var(--color-border-strong);
		border-radius: var(--radius-input, var(--radius-md));
		background: var(--color-background);
		font-weight: var(--font-normal);
	}

	.sidebar-rail[data-inside] .rail-search-btn:hover {
		border-color: var(--color-text);
		background: var(--color-background);
	}

	.sidebar-rail[data-inside] .rail-nav {
		gap: var(--space-0-5);
		margin-block-end: var(--space-2);
	}

	.sidebar-rail[data-inside] .rail-nav :global(.rail-item) {
		min-height: var(--tap-target-min);
		margin: 0;
		padding-block: 0;
		padding-inline: var(--rail-glyph-pad) var(--space-3);
		color: var(--color-text);
		font-size: var(--text-base);
	}

	.sidebar-rail[data-inside] .rail-nav :global(.rail-item svg) {
		color: var(--color-text-secondary);
	}

	.sidebar-rail[data-inside] .rail-nav :global(.rail-item:hover) {
		background-color: var(--color-surface-secondary);
	}

	/* The place you are on: --color-link on the brand's pale tint (the
	   prototype measured 5.12:1 where the brand's own red was 4.16). */
	.sidebar-rail[data-inside] .rail-nav :global(.rail-item--active),
	.sidebar-rail[data-inside] .rail-nav :global(.rail-item--active:hover) {
		background-color: var(--color-interactive-subtle);
		color: var(--color-link);
	}

	.sidebar-rail[data-inside] .rail-nav :global(.rail-item--active svg) {
		color: currentColor;
	}

	/* You and the theme, at the foot, behind a rule. */
	.rail-foot {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding-block-start: var(--space-2);
		border-block-start: var(--border-width) var(--border-style) var(--color-border);
	}

	.rail-foot__theme :global(.theme-toggle) {
		display: grid;
		place-items: center;
		inline-size: var(--space-10);
		block-size: var(--space-10);
		min-height: 0;
		padding: 0;
		color: var(--color-text-secondary);
	}

	.rail-foot__theme :global(.theme-toggle:hover) {
		background-color: var(--color-surface-secondary);
	}

	.rail-foot__theme :global(.theme-toggle:focus-visible) {
		outline: var(--border-width-thick) solid var(--color-focus);
		outline-offset: calc(-1 * var(--border-width-thick));
	}

	.rail-foot__theme :global(svg) {
		flex-shrink: 0;
		max-width: none;
		width: var(--rail-glyph);
		height: var(--rail-glyph);
	}

	.rail-fold {
		flex: none;
		display: grid;
		place-items: center;
		inline-size: var(--space-10);
		block-size: var(--space-10);
		padding: 0;
		border: none;
		border-radius: var(--radius-md);
		background: none;
		color: var(--color-text-secondary);
		cursor: pointer;
		transition: var(--transition-colors);
	}

	.rail-fold :global(svg) {
		flex-shrink: 0;
		max-width: none;
		width: var(--space-5);
		height: var(--space-5);
	}

	.rail-fold:hover {
		background-color: var(--color-surface-secondary);
		color: var(--color-text);
	}

	/* The pin, while it is open over the page: tinted, so it reads as the way
	   to keep it. */
	.rail-fold[data-pin] {
		background-color: var(--color-interactive-subtle);
		color: var(--color-link);
	}

	.rail-fold:focus-visible,
	.rail-search-btn:focus-visible,
	.rail-studio-btn:focus-visible,
	.rail-logo__link:focus-visible {
		outline: var(--border-width-thick) solid var(--color-focus);
		outline-offset: calc(-1 * var(--border-width-thick));
	}

	/* Your portals and History share what room is left; History gives way. */
	.rail-lists {
		display: flex;
		flex-direction: column;
		flex: 0 1 auto;
		min-block-size: 0;
		overflow: hidden;
	}

	/* FOLDED: icons alone (the owner's D2 pick, "as the real app"); every
	   word stays for a screen reader. Your portals keep their covers and bars
	   of progress; History waits for the sidebar to open. */
	@container rail (width < 10rem) {
		.rail-logo {
			flex-direction: column;
		}

		.rail-logo__name,
		.rail-search-btn__label,
		.rail-search-btn__kbd,
		.rail-studio-btn__label,
		.rail-nav :global(.rail-item__label),
		.rail-theme-toggle :global(.theme-toggle__label),
		.rail-lists :global(:is(.rail-portal__name, .rail-portals__all)),
		.sidebar-rail :global(.user-trigger__details) {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}

		.rail-lists :global(:is(.rail-history, .rail-group__head)) {
			display: none;
		}

		.rail-lists :global(.rail-portal) {
			grid-template-columns: minmax(0, 1fr);
			justify-items: center;
		}

		.rail-lists :global(.rail-portal__words) {
			inline-size: var(--space-10);
		}

		/* Inside, folded: each glyph centred on its row, You's initial above
		   the theme (prototype H's drail=bare). */
		.sidebar-rail[data-inside] .rail-logo__link {
			justify-content: center;
			padding: var(--space-1) 0;
		}

		.sidebar-rail[data-inside] .rail-nav :global(.rail-item),
		.sidebar-rail[data-inside] .rail-search-btn {
			justify-content: center;
			padding: 0;
		}

		.sidebar-rail[data-inside] .rail-search-btn {
			min-height: var(--tap-target-min);
		}

		.rail-foot {
			flex-direction: column;
			align-items: stretch;
		}

		.rail-foot :global(.user-trigger.user-trigger--inside) {
			justify-content: center !important;
			padding: 0 !important;
		}

		.rail-foot__theme {
			align-self: center;
		}
	}

	/* A pointer resting on the folded rail opens it, so there it needs no
	   button; a touch screen keeps it, as its way in. */
	@media (hover: hover) {
		@container rail (width < 10rem) {
			.rail-fold {
				display: none;
			}
		}
	}
</style>
