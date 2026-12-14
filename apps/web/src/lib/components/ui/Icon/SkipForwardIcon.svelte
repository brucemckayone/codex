<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';
	const { size, ...restProps }: IconProps = $props();
</script>

<!-- Forward 15 seconds (prototype H, kit/app.js IC.fwd): a step on and a bar. -->
<IconBase {size} {...restProps}>
	<path d="M17 6v12" />
	<path d="M5 6.5v11a.5.5 0 0 0 .8.4L14 12 5.8 6.1a.5.5 0 0 0-.8.4z" fill="currentColor" />
</IconBase>
