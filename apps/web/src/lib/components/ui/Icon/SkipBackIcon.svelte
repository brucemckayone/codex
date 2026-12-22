<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';
	const { size, ...restProps }: IconProps = $props();
</script>

<!-- Back 15 seconds (prototype H, kit/app.js IC.back): a bar and a step back. -->
<IconBase {size} {...restProps}>
	<path d="M7 6v12" />
	<path d="M19 6.5v11a.5.5 0 0 1-.8.4L10 12l8.2-5.9a.5.5 0 0 1 .8.4z" fill="currentColor" />
</IconBase>
