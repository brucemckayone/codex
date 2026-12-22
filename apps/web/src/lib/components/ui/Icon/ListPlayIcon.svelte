<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';
	const { size, ...restProps }: IconProps = $props();
</script>

<!-- Up next (prototype H, kit/side.js SI.queue): lines and a play mark. -->
<IconBase {size} {...restProps}>
	<path d="M4 6.5h12M4 12h12M4 17.5h7" />
	<path d="M15 14.5v6l5-3z" fill="currentColor" stroke="none" />
</IconBase>
