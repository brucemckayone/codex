<script lang="ts">
	import type { LayoutUser } from '$lib/types';
	import { page } from '$app/state';
	import { createTooltip, melt } from '@melt-ui/svelte';
	import { submitFormPost } from '$lib/utils/navigation';
	import { buildPlatformUrl } from '$lib/utils/subdomain';
	import { useStudioAccess } from '$lib/utils/studio-access.svelte';
	import {
		LogInIcon,
		UserIcon,
		LibraryIcon,
		LayoutDashboardIcon,
	} from '$lib/components/ui/Icon';
	import Avatar from '$lib/components/ui/Avatar/Avatar.svelte';
	import AvatarImage from '$lib/components/ui/Avatar/AvatarImage.svelte';
	import AvatarFallback from '$lib/components/ui/Avatar/AvatarFallback.svelte';
	import DropdownMenu from '$lib/components/ui/DropdownMenu/DropdownMenu.svelte';
	import DropdownMenuTrigger from '$lib/components/ui/DropdownMenu/DropdownMenuTrigger.svelte';
	import DropdownMenuContent from '$lib/components/ui/DropdownMenu/DropdownMenuContent.svelte';
	import DropdownMenuItem from '$lib/components/ui/DropdownMenu/DropdownMenuItem.svelte';
	import DropdownMenuSeparator from '$lib/components/ui/DropdownMenu/DropdownMenuSeparator.svelte';
	import { NavBadge } from '$lib/components/layout/NavBadge';
	import { dueBadgeLabel } from '$lib/membership/payment-due';
	import { usePaymentsDue } from '$lib/membership/payments-due.svelte';
	import * as m from '$paraglide/messages';

	interface Props {
		user: LayoutUser | null;
		expanded?: boolean;
		/**
		 * The frame's foot, for someone inside (prototype H, kit/side.css
		 * `.sd-foot`): the initial (or picture) and the name, in a place's
		 * row that opens the You page (Codex-4mxee.10.5; H `data-go="you"`),
		 * marked as the page you are on there. The theme is its own button
		 * beside it. Everyone else keeps the account menu.
		 */
		inside?: boolean;
		/**
		 * The org someone is inside: a plan of its past due puts the payment
		 * dot on the face (Codex-4mxee.10.7, home-you U2), with its words for
		 * a screen reader on You.
		 */
		orgId?: string | null;
	}

	const { user, expanded = false, inside = false, orgId = null }: Props = $props();

	const payments = usePaymentsDue(() => (inside ? orgId : null));
	const payBadgeId = $props.id();
	const dueCount = $derived(payments.due.length);

	const onYou = $derived(page.url.pathname === '/you');

	const studioAccess = useStudioAccess(() => ({ user, url: page.url }));
	const canAccessStudio = $derived(studioAccess.canAccessStudio);
	const studioHref = $derived(studioAccess.studioHref);

	function getInitials(name: string): string {
		return name
			.split(' ')
			.map((part) => part[0])
			.slice(0, 2)
			.join('')
			.toUpperCase();
	}

	const {
		elements: { trigger: tooltipTrigger, content: tooltipContent },
		states: { open: tooltipOpen },
	} = createTooltip({
		positioning: { placement: 'right' },
		openDelay: 0,
		closeDelay: 0,
		forceVisible: true,
	});
</script>

{#if user && inside}
	<!-- Someone inside: You, a place of its own (prototype H `.sd-me`). -->
	<a
		href="/you"
		class="user-trigger user-trigger--inside"
		class:user-trigger--current={onYou}
		aria-current={onYou ? 'page' : undefined}
		aria-label={expanded ? undefined : user.name}
		aria-describedby={dueCount > 0 ? payBadgeId : undefined}
	>
		<span class="user-trigger__face">
			<Avatar class="user-trigger__avatar">
				{#if user.image}
					<AvatarImage src={user.image} alt="" />
				{/if}
				<AvatarFallback>{user.name.trim().charAt(0).toUpperCase()}</AvatarFallback>
			</Avatar>
			<!-- An each of one, never an {#if} child (async mode). -->
			{#each dueCount > 0 ? [payBadgeId] : [] as id (id)}
				<NavBadge badge="payment" on="face" {id} label={dueBadgeLabel(dueCount)} />
			{/each}
		</span>
		{#if expanded}
			<div class="user-trigger__details">
				<span class="user-trigger__name">{user.name}</span>
			</div>
		{/if}
	</a>
{:else if user}
	<!-- Authenticated -->
	<DropdownMenu positioning={{ placement: 'right-end', gutter: 12 }}>
		<DropdownMenuTrigger class="user-trigger">
			<Avatar class="user-trigger__avatar">
				{#if user.image}
					<AvatarImage src={user.image} alt={user.name} />
				{/if}
				<AvatarFallback>{getInitials(user.name)}</AvatarFallback>
			</Avatar>
			{#if expanded}
				<div class="user-trigger__details">
					<span class="user-trigger__name">{user.name}</span>
					<span class="user-trigger__email">{user.email}</span>
				</div>
			{/if}
		</DropdownMenuTrigger>
		<DropdownMenuContent class="user-dropdown">
			<!-- User info header -->
			<div class="user-dropdown__header">
				<Avatar class="user-dropdown__avatar">
					{#if user.image}
						<AvatarImage src={user.image} alt={user.name} />
					{/if}
					<AvatarFallback>{getInitials(user.name)}</AvatarFallback>
				</Avatar>
				<div class="user-dropdown__info">
					<span class="user-dropdown__name">{user.name}</span>
					<span class="user-dropdown__email">{user.email}</span>
				</div>
			</div>
			<DropdownMenuSeparator />
			<a href={buildPlatformUrl(page.url, '/account')} class="user-dropdown__link">
				<DropdownMenuItem class="user-dropdown__item">
					<UserIcon size={16} />
					<span>{m.nav_account()}</span>
				</DropdownMenuItem>
			</a>
			<a href={buildPlatformUrl(page.url, '/library')} class="user-dropdown__link">
				<DropdownMenuItem class="user-dropdown__item">
					<LibraryIcon size={16} />
					<span>{m.nav_library()}</span>
				</DropdownMenuItem>
			</a>
			{#if canAccessStudio}
				<a href={studioHref} class="user-dropdown__link">
					<DropdownMenuItem class="user-dropdown__item">
						<LayoutDashboardIcon size={16} />
						<span>{m.nav_studio()}</span>
					</DropdownMenuItem>
				</a>
			{/if}
			<DropdownMenuSeparator />
			<button type="button" class="user-dropdown__logout-btn" onclick={() => submitFormPost('/logout')}>
				<DropdownMenuItem class="user-dropdown__item user-dropdown__item--danger">
					<LogInIcon size={16} />
					<span>{m.nav_log_out()}</span>
				</DropdownMenuItem>
			</button>
		</DropdownMenuContent>
	</DropdownMenu>
{:else}
	<!-- Unauthenticated -->
	{#if expanded}
		<div class="user-section-unauth">
			<a href="/login" class="sign-in-link">
				<LogInIcon />
				<span class="sign-in-link__label">{m.sidebar_sign_in()}</span>
			</a>
			<a href="/register" class="register-link">{m.sidebar_register()}</a>
		</div>
	{:else}
		<a
			href="/login"
			class="user-section-unauth user-section-unauth--collapsed"
			aria-label={m.sidebar_sign_in()}
			use:melt={$tooltipTrigger}
		>
			<LogInIcon />
		</a>
		{#if $tooltipOpen}
			<div use:melt={$tooltipContent} class="user-tooltip">
				{m.sidebar_sign_in()}
			</div>
		{/if}
	{/if}
{/if}

<style>
	/* ── Trigger (avatar button at bottom of sidebar) ── */
	:global(.user-trigger) {
		display: flex !important;
		align-items: center !important;
		gap: var(--space-3) !important;
		padding: var(--space-2) var(--space-3) var(--space-2) var(--space-2) !important;
		margin: 0 var(--space-2) !important;
		border-radius: var(--radius-md) !important;
		transition: background-color var(--duration-fast) var(--ease-default) !important;
		min-height: var(--space-10) !important;
		cursor: pointer !important;
	}

	:global(.user-trigger:hover) {
		background-color: color-mix(in oklch, var(--color-interactive) 12%, transparent) !important;
	}

	/* The face's host: the payment dot sits at its corner. */
	.user-trigger__face {
		position: relative;
		display: inline-flex;
		flex-shrink: 0;
	}

	:global(.user-trigger__avatar) {
		width: var(--space-8) !important;
		height: var(--space-8) !important;
		flex-shrink: 0 !important;
	}

	/* Inside, the foot's row reads as one of the sidebar's places (prototype
	   H, `.sd-me`): a hand's 44px, the body size, the initial tinted with the
	   brand. The theme sits beside it, so the row takes what room is left. */
	:global(.user-trigger.user-trigger--inside) {
		flex: 1 !important;
		min-inline-size: 0 !important;
		min-height: var(--tap-target-min) !important;
		margin: 0 !important;
		padding: 0 var(--space-3) !important;
		gap: var(--space-3) !important;
		background: none;
		border: none;
		color: var(--color-text);
		font: inherit;
		font-weight: var(--font-medium);
		text-align: start;
	}

	:global(.user-trigger.user-trigger--inside:hover) {
		background-color: var(--color-surface-secondary) !important;
	}

	/* On You: marked as the sidebar's places are (`.rail-item--active`). */
	:global(.user-trigger.user-trigger--inside.user-trigger--current) {
		background-color: color-mix(in oklch, var(--color-interactive) 15%, transparent) !important;
		color: var(--color-link);
	}

	:global(.user-trigger--current) .user-trigger__name {
		color: inherit;
	}

	a.user-trigger {
		text-decoration: none;
	}

	:global(.user-trigger.user-trigger--inside:focus-visible) {
		outline: var(--border-width-thick) solid var(--color-focus);
		outline-offset: calc(-1 * var(--border-width-thick));
	}

	:global(.user-trigger--inside .user-trigger__avatar) {
		/* The org's logo size at the sidebar's top, floored at the real app's
		   32px as the rail's glyphs are. */
		width: max(2rem, var(--space-8)) !important;
		height: max(2rem, var(--space-8)) !important;
	}

	:global(.user-trigger--inside .avatar-fallback) {
		background-color: var(--color-interactive-subtle);
		color: var(--color-link);
		font-size: inherit;
		font-weight: var(--font-semibold);
	}

	:global(.user-trigger--inside) .user-trigger__details {
		opacity: 1;
		transform: none;
	}

	:global(.user-trigger--inside) .user-trigger__name {
		font-size: inherit;
	}

	.user-trigger__details {
		display: flex;
		flex-direction: column;
		gap: var(--space-0-5);
		overflow: hidden;
		min-width: 0;
		opacity: 0;
		transition:
			opacity var(--duration-normal) var(--ease-default),
			transform var(--duration-normal) var(--ease-out);
		transform: translateX(calc(-1 * var(--space-1)));
	}

	:global([data-expanded='true']) .user-trigger__details {
		opacity: 1;
		transform: translateX(0);
	}

	@media (prefers-reduced-motion: reduce) {
		.user-trigger__details {
			transition: opacity var(--duration-fast) var(--ease-default);
			transform: none;
		}
	}

	.user-trigger__name {
		font-size: var(--text-sm);
		font-weight: var(--font-medium);
		color: var(--color-text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.user-trigger__email {
		font-size: var(--text-xs);
		color: var(--color-text-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* ── Dropdown panel ── */
	:global(.user-dropdown) {
		min-width: 220px !important;
		padding: var(--space-1) !important;
	}

	/* User info header inside dropdown */
	.user-dropdown__header {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
	}

	:global(.user-dropdown__avatar) {
		width: var(--space-10) !important;
		height: var(--space-10) !important;
		flex-shrink: 0 !important;
	}

	.user-dropdown__info {
		display: flex;
		flex-direction: column;
		gap: var(--space-0-5);
		overflow: hidden;
		min-width: 0;
	}

	.user-dropdown__name {
		font-size: var(--text-sm);
		font-weight: var(--font-semibold);
		color: var(--color-text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.user-dropdown__email {
		font-size: var(--text-xs);
		color: var(--color-text-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* Menu item with icon */
	:global(.user-dropdown__item) {
		gap: var(--space-2) !important;
		font-size: var(--text-sm) !important;
	}

	:global(.user-dropdown__item--danger) {
		color: var(--color-error) !important;
	}

	:global(.user-dropdown__item--danger[data-highlighted]) {
		color: var(--color-error) !important;
		background-color: color-mix(in oklch, var(--color-error) 10%, transparent) !important;
	}

	/* Links inside dropdown — reset decoration */
	.user-dropdown__link {
		text-decoration: none;
		color: inherit;
	}

	.user-dropdown__logout-btn {
		width: 100%;
		padding: 0;
		text-align: left;
		background: none;
		border: none;
		cursor: pointer;
	}

	/* ── Unauthenticated states ── */
	.user-section-unauth {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-3);
		margin: 0 var(--space-2);
	}

	.user-section-unauth--collapsed {
		flex-direction: row;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-md);
		color: var(--color-text-secondary);
		min-height: var(--space-10);
		text-decoration: none;
		transition: background-color var(--duration-fast) var(--ease-default);
	}

	.user-section-unauth--collapsed:hover {
		background-color: var(--color-surface-secondary);
		color: var(--color-text);
	}

	/* Rail-strip glyphs are sized from the density-aware scale rather than a
	   literal `size` prop, so they grow with the rail instead of staying pinned
	   while the org's density inflates everything around them. --rail-glyph is
	   inherited from .sidebar-rail; the fallback keeps this component correct in
	   isolation. `max-width: none` defeats reset.css's `max-width: 100%` on svg,
	   which would otherwise cap the width at the content box while `height`
	   obeys, yielding a squashed non-square glyph. */
	.user-section-unauth :global(svg) {
		flex-shrink: 0;
		max-width: none;
		width: var(--rail-glyph, var(--space-5-5));
		height: var(--rail-glyph, var(--space-5-5));
	}

	.sign-in-link {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		color: var(--color-text-secondary);
		text-decoration: none;
		font-size: var(--text-sm);
		font-weight: var(--font-medium);
		transition: color var(--duration-fast) var(--ease-default);
	}

	.sign-in-link:hover {
		color: var(--color-text);
	}

	.sign-in-link__label {
		opacity: 0;
		transform: translateX(calc(-1 * var(--space-1)));
		transition:
			opacity var(--duration-normal) var(--ease-default),
			transform var(--duration-normal) var(--ease-out);
	}

	:global([data-expanded='true']) .sign-in-link__label {
		opacity: 1;
		transform: translateX(0);
	}

	@media (prefers-reduced-motion: reduce) {
		.sign-in-link__label {
			transition: opacity var(--duration-fast) var(--ease-default);
			transform: none;
		}
	}

	.register-link {
		font-size: var(--text-xs);
		color: var(--color-text-tertiary);
		text-decoration: none;
		padding-left: calc(20px + var(--space-3));
	}

	.register-link:hover {
		color: var(--color-link);
	}

	/* Tooltip for collapsed unauth state */
	.user-tooltip {
		background: var(--color-surface-secondary);
		color: var(--color-text);
		border: var(--border-width) var(--border-style) var(--color-border);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		padding: var(--space-1) var(--space-2);
		font-size: var(--text-xs);
		z-index: var(--z-dropdown);
		pointer-events: none;
	}
</style>
