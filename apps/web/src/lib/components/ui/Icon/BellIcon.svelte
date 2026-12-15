<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';

	const { size, ...restProps }: IconProps = $props();
</script>

<IconBase {size} {...restProps}>
	<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
	<path d="M10 21h4" />
</IconBase>
