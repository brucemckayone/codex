<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';

	const { size, ...restProps }: IconProps = $props();
</script>

<IconBase {size} {...restProps}>
	<path d="M14 4h5v16h-5" />
	<path d="M10 8 6 12l4 4" />
	<path d="M6 12h9" />
</IconBase>
