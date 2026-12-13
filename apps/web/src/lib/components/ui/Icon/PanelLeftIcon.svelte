<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';
	const { size, ...restProps }: IconProps = $props();
</script>

<IconBase {size} {...restProps}>
	<rect width="18" height="18" x="3" y="3" rx="2" />
	<path d="M9 3v18" />
</IconBase>
