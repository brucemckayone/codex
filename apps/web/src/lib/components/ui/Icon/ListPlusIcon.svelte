<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';
	const { size, ...restProps }: IconProps = $props();
</script>

<!-- Play next (prototype H, kit/piece.js PI.next): lines and a plus. -->
<IconBase {size} {...restProps}>
	<path d="M4 6h12M4 12h12M4 18h7" />
	<path d="M17 15v6M14 18h6" />
</IconBase>
