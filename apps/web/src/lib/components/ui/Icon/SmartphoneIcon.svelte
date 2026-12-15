<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';

	const { size, ...restProps }: IconProps = $props();
</script>

<IconBase {size} {...restProps}>
	<rect x="7" y="2.5" width="10" height="19" rx="2.5" />
	<path d="M11 18.5h2" />
</IconBase>
