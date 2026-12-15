<script lang="ts">
	import type { IconProps } from './types';
	import IconBase from './IconBase.svelte';
	const { size, ...restProps }: IconProps = $props();
</script>

<!-- Share (prototype H, kit/piece.js PI.share): an arrow out of a tray. -->
<IconBase {size} {...restProps}>
	<path d="M12 3v12" />
	<path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
	<path d="M5 12.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5" />
</IconBase>
