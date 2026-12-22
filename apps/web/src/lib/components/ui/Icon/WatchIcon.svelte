<!-- A screen with a play mark: Watch (prototype H, kit/app.js IC.film). -->
<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';
	const { size, ...restProps }: IconProps = $props();
</script>

<IconBase {size} {...restProps}>
	<rect x="3" y="5" width="18" height="14" rx="2" />
	<path d="m10 9 5 3-5 3z" />
</IconBase>
