<!--
  @component Their picture on You, in the drawn round; with none (or one that
  does not load) the mark, which is drawn once as they arrive, from its middle
  outwards along its own line. With less movement it is simply there.
-->
<script lang="ts">
  import MARK_URL from '../art/mark-288.webp?url';
  import { PEN_LINE } from './pen-line';

  const { src }: { src: string | null } = $props();
  const uid = $props.id();

  let failed = $state<string | null>(null);
  const shown = $derived(src && src !== failed ? src : null);
  /** The pen has been round once: the picture stands by itself. */
  let drawn = $state(false);

  /** Listened for here: Svelte's types have no `onanimationcancel`. */
  function once(svg: SVGSVGElement) {
    const done = () => {
      drawn = true;
    };
    svg.addEventListener('animationend', done);
    svg.addEventListener('animationcancel', done);
    return () => {
      svg.removeEventListener('animationend', done);
      svg.removeEventListener('animationcancel', done);
    };
  }
</script>

<div class="yu__mark" class:yu__mark--own={shown !== null}>
  {#if shown}
    <img class="yu__pic" src={shown} alt="" decoding="async" onerror={() => (failed = shown)} />
  {:else}
    <svg viewBox="2.5 4.35 95 91.3" aria-hidden="true" {@attach once}>
      {#if !drawn}
        <mask id="{uid}-pen" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <path d={PEN_LINE} pathLength="1" transform="scale(0.1)" />
        </mask>
      {/if}
      <image href={MARK_URL} x="2.5" y="4.35" width="95" height="91.3" mask={drawn ? undefined : `url(#${uid}-pen)`} />
    </svg>
  {/if}
</div>
