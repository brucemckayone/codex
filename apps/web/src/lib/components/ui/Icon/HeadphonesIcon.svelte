<!-- Headphones: Listen (prototype H, kit/app.js IC.listen). -->
<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';
	const { size, ...restProps }: IconProps = $props();
</script>

<IconBase {size} {...restProps}>
	<path d="M4 15v-3a8 8 0 0 1 16 0v3" />
	<rect x="3" y="14" width="4" height="6" rx="1.5" />
	<rect x="17" y="14" width="4" height="6" rx="1.5" />
</IconBase>
