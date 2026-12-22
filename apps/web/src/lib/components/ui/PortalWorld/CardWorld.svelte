<!--
  @component CardWorld

  A portal card's world (Codex-4mxee.10.3; prototype H rounds B2, P6, P6c:
  `kit/portalfade.js` cardWorlds, tintCard). Rendered by the styled portal
  card INSIDE its media box, under the cover (`StyledCard`'s `under`).

  - `world`: a still of the portal's world as the card's ground, live while
    a pointer rests on the card or it holds the focus, on a desktop only.
    The cover's own alpha falls away into it (`card-world.css`, `--pf-mask`).
    Drawn once the card comes near the screen; until then, and with no
    WebGL2, the style's own ground shows.
  - `tint`: no canvas. The world's colour, read once, is laid over the
    style's own fill (`--pf-world`), so its inks keep their contrast.

  It reports what it has drawn through `onground`, and the card writes it on
  itself (`data-cworld-drawn`, `--pf-world`): this component never touches
  the card's DOM.
-->
<script lang="ts">
  import './card-world.css';
  import { brandLights, coverLights, cssColour, luminance, type Rgb, rgbCss, worldPalette } from './world-colours';
  import { startWorld, type WorldHandle } from './world-driver';
  import type { PixelBox } from './world-lift';
  import { cardArc, type PortalWorldId } from './world-model';
  import type { CardGround } from './card-ground';

  interface Props {
    ground: Exclude<CardGround, 'none'>;
    world: PortalWorldId;
    cover: string | null;
    stages: number;
    /** Names the world in the cost probe. */
    name: string;
    /**
     * What it has drawn, as a patch the card merges: drawn and its world's
     * tone (`--pf-world`), and a world card's lift and pace (`measure`).
     */
    onground: (patch: { drawn?: boolean; tone?: string; measure?: string }) => void;
  }

  const { ground, world, cover, stages, name, onground }: Props = $props();

  /** How far off screen a card starts reading its colours and compiling its world. */
  const NEAR_MARGIN = '200px';
  const HOVER = '(hover: hover) and (pointer: fine)';

  let canvas: HTMLCanvasElement | undefined = $state();
  let mark: HTMLSpanElement | undefined = $state();

  /**
   * Runs `fn` once `el` first comes near the screen; returns the cancel.
   * With no IntersectionObserver nothing runs: the style's own ground stays.
   */
  function whenNear(el: Element, fn: () => void): () => void {
    if (typeof IntersectionObserver === 'undefined') return () => {};
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          fn();
        }
      },
      { rootMargin: NEAR_MARGIN }
    );
    io.observe(el);
    return () => io.disconnect();
  }

  /** The card's own ground, or (a glass, which has none) a near-black from the brand where its words are light. */
  function groundOf(card: Element): { colour: Rgb; dark: boolean } | null {
    const own = cssColour(getComputedStyle(card).backgroundColor);
    if (own) return { colour: own, dark: luminance(own) < 0.4 };
    const title = card.querySelector('.sc__title') ?? card;
    const ink = cssColour(getComputedStyle(title).color);
    const dark = ink ? luminance(ink) > 0.5 : false;
    const probe = document.createElement('i');
    probe.style.color = dark
      ? 'oklch(from var(--color-brand-primary) 0.14 0 h)'
      : 'var(--color-background)';
    card.appendChild(probe);
    const colour = cssColour(getComputedStyle(probe).color);
    probe.remove();
    return colour ? { colour, dark } : null;
  }

  /** Where its world shows: below its cover (or its letter), in its own pixels. */
  function belowCover(card: Element, shot: { width: number; height: number }): PixelBox {
    const box = canvas?.getBoundingClientRect();
    const cover = card.querySelector('.sc__img, .sc__glyph')?.getBoundingClientRect();
    if (!box?.height || !cover) return [0, Math.round(shot.height * 0.6), shot.width, shot.height];
    const share = Math.max(0.1, Math.min(1, (box.bottom - cover.bottom) / box.height));
    const rows = Math.max(1, Math.round(shot.height * share));
    return [0, shot.height - rows, shot.width, rows];
  }

  // A world: started as the card comes near, live under a resting pointer.
  $effect(() => {
    if (ground !== 'world' || !canvas) return;
    const el = canvas;
    const card = el.closest('.sc');
    if (!card) return;
    const body = card.querySelector('.sc__body');
    let handle: WorldHandle | null = null;
    let stopHover = () => {};
    const cancel = whenNear(card, () => {
      handle = startWorld({
        canvas: el,
        host: card,
        name,
        mode: 'card',
        world,
        cover,
        arc: cardArc(stages),
        ground: () => groundOf(card),
        words: () => (body ? [...body.children] : []),
        showsIn: (shot) => belowCover(card, shot),
        onDrawn: (tone) => onground({ drawn: true, tone }),
        onMeasured: (m) => onground({ measure: `${m.dim} ${Math.round(m.hold * 100) / 100} ${m.pace}` }),
      });
      if (!handle || !matchMedia(HOVER).matches) return;
      const live = handle;
      const on = () => live.live(true);
      // A focus moving inside the card keeps it live.
      const off = () =>
        requestAnimationFrame(() => {
          if (!card.matches(':hover, :focus-within')) live.live(false);
        });
      card.addEventListener('pointerenter', on);
      card.addEventListener('pointerleave', off);
      card.addEventListener('focusin', on);
      card.addEventListener('focusout', off);
      stopHover = () => {
        card.removeEventListener('pointerenter', on);
        card.removeEventListener('pointerleave', off);
        card.removeEventListener('focusin', on);
        card.removeEventListener('focusout', off);
      };
    });
    return () => {
      cancel();
      stopHover();
      handle?.stop();
    };
  });

  // A tint: the world's colour, read once as the card comes near.
  $effect(() => {
    if (ground !== 'tint' || !mark) return;
    const card = mark.closest('.sc');
    if (!card) return;
    let gone = false;
    const cancel = whenNear(card, () => {
      const lights = cover ? coverLights(cover).catch(() => brandLights(card)) : Promise.resolve(brandLights(card));
      void lights
        .then((found) => {
          if (gone) return;
          const background = cssColour(getComputedStyle(card).getPropertyValue('--color-background').trim()) ?? [1, 1, 1];
          const [tint] = worldPalette({ lights: found, world, dark: false, ground: background });
          onground({ drawn: true, tone: rgbCss(tint) });
        })
        .catch(() => {
          // Its own fill stays: a tint is only ever laid over it.
        });
    });
    return () => {
      gone = true;
      cancel();
    };
  });
</script>

{#if ground === 'world'}
  <canvas bind:this={canvas} class="sc__world" aria-hidden="true"></canvas>
{:else}
  <span bind:this={mark} class="sc__world-mark" hidden></span>
{/if}
