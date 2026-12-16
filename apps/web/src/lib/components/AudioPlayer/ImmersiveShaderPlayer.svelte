<!--
  @component ImmersiveShaderPlayer

  Fullscreen overlay that renders a shader preset driven by audio frequency
  data. The shader responds in real-time to bass, mids, treble, and amplitude
  extracted from the audio element via the AudioAnalyser.

  Mouse interaction still works — hover/click drive both mouse and audio inputs.

  @prop {HTMLAudioElement} audioElement - The audio element to analyse
  @prop {string | null} shaderPreset - The piece's own preset, if any; `immersivePreset()`
    decides what paints (the piece's, else the org's brand shader, else flow)
  @prop {() => void} onclose - Called when user exits immersive mode
  @prop {HTMLElement | null} opener - What opened it; focus goes back there as it closes

  WHAT IT COSTS (Codex-4mxee.10.6; lane A's "keep", `immersive-gl.ts`): at
  most 0.4 megapixels a frame and 30 frames a second, drawn small and
  stretched (soft light reads the same); inside an org, through the page's
  one WebGL context, lent by the layout's ShaderHero, into a 2D canvas, so
  the page never holds a second. Under reduced motion it draws one still
  frame, and again only for a new size; its controls still work.

  BACK AND ESCAPE close it. Open, it is a history step (`page.state.immersive`),
  so Back closes it before it leaves the page; closed any other way it takes
  its step back off.
-->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import type { Attachment } from 'svelte/attachments';
  import { pushState } from '$app/navigation';
  import { page } from '$app/state';
  import { createAudioAnalyser, type AudioAnalyserHandle } from './audio-analyser';
  import {
    getBrandPresetId,
    getShaderConfig,
    presetIsUnknown,
    type ShaderConfig,
    warnUnknownPreset,
  } from '$lib/components/ui/ShaderHero/shader-config';
  import { destroyRenderer, startRenderer } from '$lib/components/ui/ShaderHero/start-renderer';
  import {
    borrowContext,
    isLending,
    onLentContext,
  } from '$lib/components/ui/ShaderHero/lent-context';
  import { createPollConfig } from '$lib/components/ui/ShaderHero/use-poll-config';
  import type { ShaderRenderer, MouseState, AudioState } from '$lib/components/ui/ShaderHero/renderer-types';
  import { PlayIcon, PauseIcon, Volume2Icon, VolumeXIcon, XIcon } from '$lib/components/ui/Icon';
  import {
    createMediaKeyboardHandler,
    MediaLiveRegion,
  } from '$lib/components/media-a11y';
  import { describeThrown } from '$lib/client-log';
  import { logger } from '$lib/observability';
  import { lockScroll } from '$lib/utils/scroll-lock';
  import { immersivePreset } from './immersive-preset';
  import { frameDue, immersiveSize, LentTarget } from './immersive-gl';

  interface Props {
    audioElement: HTMLAudioElement;
    /** The piece's own shader preset; null or 'none' when it has none. */
    shaderPreset: string | null;
    onclose: () => void;
    /** Content title — threads through to `aria-label` on the overlay landmark. */
    title?: string;
    /**
     * What opened it, from the open event, so focus goes back there as it
     * closes. Never `activeElement`: a click or a tap in WebKit (Safari,
     * every iOS browser) focuses no button, so that is <body>.
     */
    opener?: HTMLElement | null;
  }

  const { audioElement, shaderPreset, onclose, title = '', opener = null }: Props = $props();

  // Renderer/analyser failures currently exit via `onclose()`. Track a surfaced
  // error so the live region can announce it before the overlay unmounts.
  let rendererError = $state<string | null>(null);
  let rendererReady = $state(false);

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let overlayEl: HTMLDialogElement | undefined = $state();
  let gl: WebGL2RenderingContext | null = null;
  /** On a lent context: its own output, read back into the canvas's 2D. */
  let lent: LentTarget | null = null;
  let ctx2d: CanvasRenderingContext2D | null = null;
  let stopHearingLent: (() => void) | null = null;
  /** When the last frame was drawn, and whether one is wanted now. */
  let lastFrame = Number.NEGATIVE_INFINITY;
  let wantFrame = true;
  /** Where a still frame stands in the preset's time (past its start-up). */
  const STILL_AT_SECONDS = 8;
  const reducedMotion = () =>
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Its history step is pushed (Back closes it). */
  let stepped = false;
  let renderer: ShaderRenderer | null = null;
  let analyser: AudioAnalyserHandle | null = null;
  let animFrameId = 0;
  let startTime = 0;
  // Set true in onDestroy so async work resuming after an `await` can bail out
  // before touching `bind:this` refs that Svelte nulls on unmount.
  let cancelled = false;
  // Lazy-initialised in onMount once the preset is chosen. Amortises
  // getShaderConfig (forced style recalc) across ~30 frames per ShaderHero pattern.
  let pollConfig: (() => ShaderConfig) | null = null;
  let controlsVisible = $state(true);
  let controlsTimeout: ReturnType<typeof setTimeout> | null = null;

  // Audio state for UI — synced from audioElement events.
  // Initial values captured from prop; events keep them in sync thereafter.
  // svelte-ignore state_referenced_locally
  let isPlaying = $state(!audioElement.paused);
  // svelte-ignore state_referenced_locally
  let currentTime = $state(audioElement.currentTime);
  // svelte-ignore state_referenced_locally
  let duration = $state(audioElement.duration || 0);
  // svelte-ignore state_referenced_locally
  let isMuted = $state(audioElement.muted);

  const mouse: MouseState = { x: 0.5, y: 0.5, active: false, burstStrength: 0 };

  function formatTime(seconds: number): string {
    if (!seconds || Number.isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  function togglePlay() {
    if (audioElement.paused) {
      audioElement.play().catch((error: unknown) => {
        // The browser refusing playback without a gesture, or a pause/seek
        // interrupting it, is expected: the button stays a Play button.
        // Anything else is a real fault.
        if (
          error instanceof DOMException &&
          (error.name === 'NotAllowedError' || error.name === 'AbortError')
        ) {
          return;
        }
        logger.warn('immersive.play_failed', describeThrown(error));
      });
    } else {
      audioElement.pause();
    }
  }

  function toggleMute() {
    audioElement.muted = !audioElement.muted;
    isMuted = audioElement.muted;
  }

  function handleSeek(e: PointerEvent) {
    if (!overlayEl) return;
    const seekBar = (e.target as HTMLElement).closest('.immersive__seek');
    if (!seekBar) return;
    const rect = seekBar.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audioElement.currentTime = pos * duration;
  }

  function showControls() {
    controlsVisible = true;
    if (controlsTimeout) clearTimeout(controlsTimeout);
    controlsTimeout = setTimeout(() => {
      controlsVisible = false;
    }, 3000);
  }

  function handlePointerMove(e: PointerEvent) {
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) / rect.width;
    mouse.y = 1 - (e.clientY - rect.top) / rect.height;
    mouse.active = true;
    showControls();
  }

  function handleClick() {
    mouse.burstStrength = 1.0;
    showControls();
  }

  // Audio element event listeners
  function onPlay() { isPlaying = true; }
  function onPause() { isPlaying = false; }
  function onTimeUpdate() { currentTime = audioElement.currentTime; }
  function onDurationChange() {
    if (!Number.isNaN(audioElement.duration)) {
      duration = audioElement.duration;
    }
  }

  function resize() {
    if (!canvasEl || !gl) return;
    // Within the budget: the window's shape, at most 0.4 megapixels.
    const { width: w, height: h } = immersiveSize(
      window.innerWidth,
      window.innerHeight,
      window.devicePixelRatio || 1
    );
    canvasEl.width = w;
    canvasEl.height = h;
    if (lent) lent.size(w, h);
    else gl.viewport(0, 0, w, h);
    renderer?.resize(gl, w, h);
    // A new size is a new frame, under reduced motion too.
    wantFrame = true;
    if (!animFrameId && renderer) animFrameId = requestAnimationFrame(renderFrame);
  }

  function renderFrame() {
    animFrameId = 0;
    // A renderer only exists once onMount has chosen the preset and set the poller.
    if (!gl || !renderer || !canvasEl || !pollConfig) return;

    const now = performance.now();
    // A frame read back from the lent context lands first; that tick draws
    // no other (frameDue's `landed`).
    let landed = false;
    if (lent && ctx2d) {
      const shot = lent.collect();
      if (shot && shot.width === canvasEl.width && shot.height === canvasEl.height) {
        ctx2d.putImageData(new ImageData(shot.pixels, shot.width, shot.height), 0, 0);
        landed = true;
      }
    }
    const reduced = reducedMotion();
    if (lent?.reading || !frameDue({ now, last: lastFrame, reduced, wanted: wantFrame, landed })) {
      next(reduced);
      return;
    }
    lastFrame = now;
    wantFrame = false;

    const time = reduced ? STILL_AT_SECONDS : (now - startTime) / 1000;
    const w = canvasEl.width;
    const h = canvasEl.height;

    // Decay mouse burst
    if (mouse.burstStrength > 0.01) {
      mouse.burstStrength *= 0.85;
    } else {
      mouse.burstStrength = 0;
    }

    // Get audio analysis — pass through smoothed envelopes + beat pulse so
    // presets can choose raw vs. smoothed per-channel.
    let audioState: AudioState | undefined;
    if (analyser) {
      const a = analyser.getAnalysis();
      audioState = {
        bass: a.bass,
        mids: a.mids,
        treble: a.treble,
        amplitude: a.amplitude,
        bassSmooth: a.bassSmooth,
        midsSmooth: a.midsSmooth,
        trebleSmooth: a.trebleSmooth,
        amplitudeSmooth: a.amplitudeSmooth,
        beatPulse: a.beatPulse,
        energy: a.energy,
        flux: a.flux,
        centroid: a.centroid,
        beatPhase: a.beatPhase,
        onsetCount: a.onsetCount,
        active: a.active,
      };
    }

    // Build config with the immersive preset chosen at mount (see onMount).
    // Polled at ~30-frame cadence (see use-poll-config.ts) — getShaderConfig
    // forces a style recalc, so per-frame calls dominate render-loop cost.
    const config = pollConfig();

    const context = gl;
    const live = renderer;
    if (lent) lent.draw(() => live.render(context, time, mouse, config, w, h, audioState));
    else live.render(context, time, mouse, config, w, h, audioState);
    next(reduced);
  }

  /** The next frame: live, or a read still to land, or a frame still wanted. */
  function next(reduced: boolean) {
    if (cancelled) return;
    if (!reduced || lent?.reading || wantFrame) {
      animFrameId = requestAnimationFrame(renderFrame);
    }
  }

  // Back: its step is gone, so it closes (the same way out as Escape).
  $effect(() => {
    if (!page.state.immersive && stepped) {
      stepped = false;
      onclose();
    }
  });

  // Reduced motion turned off while it is open: it moves again.
  $effect(() => {
    if (typeof matchMedia !== 'function') return;
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const wake = () => {
      wantFrame = true;
      if (!animFrameId && renderer) animFrameId = requestAnimationFrame(renderFrame);
    };
    query.addEventListener?.('change', wake);
    return () => query.removeEventListener?.('change', wake);
  });

  onMount(async () => {
    if (!canvasEl) return;

    // Open, it is a history step: Back closes it before it leaves the page.
    // Where no router runs (a test, an embed) it opens with no step.
    try {
      pushState('', { ...page.state, immersive: true });
      stepped = true;
    } catch (error) {
      logger.debug('immersive.no_history_step', describeThrown(error));
    }

    // The page's one WebGL context (Codex-4mxee.10.6): inside an org the
    // layout's ShaderHero lends its own, and this draws through it into a 2D
    // canvas. While the lent one is lost it waits for nothing: making one of
    // its own then would be the page's second. With nothing lent (outside
    // the org) it keeps its own, as before.
    const borrowed = borrowContext();
    if (borrowed) {
      try {
        lent = new LentTarget(borrowed);
        ctx2d = canvasEl.getContext('2d');
      } catch (error) {
        logger.warn('immersive.lent_target_failed', describeThrown(error));
        lent = null;
      }
      gl = lent && ctx2d ? borrowed : null;
      if (gl) {
        // Lost, restored or taken back: what it made there is gone.
        stopHearingLent = onLentContext(() => {
          if (cancelled) return;
          rendererError = 'The page’s shader stopped. Exiting immersive mode.';
          setTimeout(() => onclose(), 1200);
        });
      }
    } else if (!isLending()) {
      gl = canvasEl.getContext('webgl2', {
        alpha: false,
        antialias: false,
        preserveDrawingBuffer: false,
      });
    }
    if (!gl) {
      // Announce via live region before bailing out (ref 05 §"Media elements" §4).
      rendererError = 'WebGL 2 is unavailable. Exiting immersive mode.';
      setTimeout(() => onclose(), 1200);
      return;
    }

    // Load shader renderer. The preset is decided once, here, where the org
    // layout is in the DOM to read: the piece's own shader, else the org's
    // brand shader, else flow (`immersivePreset`). The config and the renderer
    // are both built from that one id, so they always agree.
    // A saved id naming no preset plays the fallback; say so in the logs.
    if (shaderPreset && presetIsUnknown(shaderPreset)) {
      warnUnknownPreset(shaderPreset, 'content');
    }
    // `startRenderer` logs a load or init failure, destroys a half-built
    // renderer, and retries an init failure once on single-pass `film` (flow,
    // the last resort, needs float render targets).
    const context = gl;
    const started = await startRenderer(
      immersivePreset(shaderPreset, getBrandPresetId()),
      {
        gl: context,
        surface: 'immersive',
        size: () => {
          resize();
          return canvasEl ? { width: canvasEl.width, height: canvasEl.height } : null;
        },
        // Race guard: dynamic import is the long await — user may have closed the
        // overlay in the meantime, in which case canvasEl has been nulled.
        isCurrent: () => !cancelled && Boolean(canvasEl),
      }
    );
    if (cancelled || !canvasEl || !gl) {
      if (started.ok === true) destroyRenderer(started.renderer, context, 'immersive');
      return;
    }
    if (started.ok === false) {
      rendererError =
        started.reason === 'init'
          ? 'Shader initialisation failed. Exiting immersive mode.'
          : 'Unable to load shader preset. Exiting immersive mode.';
      setTimeout(() => onclose(), 1200);
      return;
    }
    renderer = started.renderer;
    // The config is built for the preset that STARTED (the fallback, if it ran).
    const chosen = started.preset;
    pollConfig = createPollConfig(() => getShaderConfig(null, chosen));

    // Create audio analyser (lazy — first time only, reuses via WeakMap)
    try {
      analyser = createAudioAnalyser(audioElement);
      await analyser.resume();
    } catch (error) {
      logger.warn('immersive.analyser_failed', describeThrown(error));
      rendererError = 'Audio analyser failed to start. Visuals will play without audio reactivity.';
      // Not fatal — continue rendering.
    }
    if (cancelled) return;

    rendererReady = true;

    // Start render loop
    startTime = performance.now();
    animFrameId = requestAnimationFrame(renderFrame);

    // Fullscreen is requested by the parent's click handler (AudioPlayer.svelte)
    // because the Fullscreen API requires fresh transient activation, which is
    // gone by the time we reach this post-await branch.

    // Event listeners
    audioElement.addEventListener('play', onPlay);
    audioElement.addEventListener('pause', onPause);
    audioElement.addEventListener('timeupdate', onTimeUpdate);
    audioElement.addEventListener('durationchange', onDurationChange);
    window.addEventListener('resize', resize);

    // Auto-hide controls after 3s
    controlsTimeout = setTimeout(() => {
      controlsVisible = false;
    }, 3000);
  });

  onDestroy(() => {
    // Signal first so any pending awaits bail before touching nulled refs.
    cancelled = true;
    cancelAnimationFrame(animFrameId);

    if (gl && renderer) {
      renderer.destroy(gl);
    }
    // What it made on the lent context goes; the context stays the hero's.
    lent?.destroy();
    lent = null;
    stopHearingLent?.();

    // Closed by its own controls (Escape, Exit), not by Back: its step goes
    // too, so Back after it leaves the page as it would have.
    if (stepped && page.state.immersive) history.back();
    stepped = false;

    // Don't destroy analyser — it's reusable via WeakMap

    audioElement.removeEventListener('play', onPlay);
    audioElement.removeEventListener('pause', onPause);
    audioElement.removeEventListener('timeupdate', onTimeUpdate);
    audioElement.removeEventListener('durationchange', onDurationChange);
    window.removeEventListener('resize', resize);

    if (controlsTimeout) clearTimeout(controlsTimeout);

    // Exit fullscreen if active
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  });

  const seekProgress = $derived(duration > 0 ? (currentTime / duration) * 100 : 0);

  /**
   * Opens as a native modal `<dialog>`, as GalleryLightbox does: the top
   * layer lifts it over the org-main stacking context (view-transition-name),
   * and the page behind goes inert, so Tab stays inside (Codex-vlphc.4).
   *
   * Moved to <body> first, as the portal it replaces did, so it inherits
   * exactly what it always has. The root (focusable, `tabindex="-1"`) takes
   * focus, so the overlay's keyboard shortcuts are heard at once (ref 05
   * §"Media elements" §9), and the page holds still until it goes: the
   * app's one counted scroll lock, which a dialog holds too.
   *
   * A `showModal()` that throws (an `InvalidStateError`; no `showModal` at
   * all is never offered, see `immersive-support.ts`) takes the player away and
   * says it has closed, or it would stay mounted over a page it never
   * covered; the page was never held. Thrown from here, with no boundary
   * above, it would halt the page's updates, so it is logged, never rethrown.
   *
   * Going, it closes BEFORE focus returns to its opener: an element behind an
   * open modal cannot take focus.
   */
  const modal: Attachment<HTMLDialogElement> = (node) => {
    document.body.appendChild(node);
    try {
      node.showModal();
    } catch (error) {
      if (node.open) node.close();
      node.remove();
      logger.warn('immersive.open_failed', describeThrown(error));
      onclose();
      return;
    }
    const unlock = lockScroll();
    node.focus();
    return () => {
      unlock();
      if (node.open) node.close();
      node.remove();
      opener?.focus({ preventScroll: true });
    };
  };

  /**
   * A close request the keys never saw (Android's back gesture): closed here,
   * the same way out as Escape. Let through, the dialog would shut itself
   * while the player stayed mounted, and the page stayed locked.
   */
  function handleCancel(e: Event) {
    e.preventDefault();
    onclose();
  }

  /**
   * Scoped keyboard handler for the portal overlay (ref 05 §"Media elements" §3
   * + §9). Escape closes, Space toggles play, Arrow keys seek.
   */
  const handleKey = createMediaKeyboardHandler({
    getMedia: () => audioElement,
    skipContainmentCheck: true,
    shortcuts: {
      playPause: () => {
        togglePlay();
        showControls();
      },
      mute: () => {
        toggleMute();
        showControls();
      },
      // Wrap `onclose` so the reactive prop isn't captured by the initial value.
      escape: () => onclose(),
      seekSecs: 10,
    },
  });

  /**
   * Keyboard contract for the seek slider (ref 05 §"Media elements" §"slider contract").
   * Slider child has role="slider" tabindex=0 — it needs its own arrow handler so
   * focused keyboard users can seek without deferring to the overlay-level shortcut.
   */
  function handleSeekKey(e: KeyboardEvent) {
    if (!duration || Number.isNaN(duration)) return;

    const fineStep = 1;
    const coarseStep = 5;

    switch (e.key) {
      case 'ArrowLeft': {
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? fineStep : coarseStep;
        audioElement.currentTime = Math.max(0, audioElement.currentTime - step);
        showControls();
        break;
      }
      case 'ArrowRight': {
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? fineStep : coarseStep;
        audioElement.currentTime = Math.min(duration, audioElement.currentTime + step);
        showControls();
        break;
      }
      case 'Home':
        e.preventDefault();
        e.stopPropagation();
        audioElement.currentTime = 0;
        showControls();
        break;
      case 'End':
        e.preventDefault();
        e.stopPropagation();
        audioElement.currentTime = duration;
        showControls();
        break;
    }
  }
</script>

<!--
  A native modal dialog (ref 05 §"Media elements" §9): keydown lives on the
  dialog itself, which takes focus as it opens, so the keyboard shortcuts are
  reachable. `showModal()` gives it the dialog role and makes it modal: the
  page behind is inert, so focus cannot leave, and Escape closes it.

  `tabindex="-1"` and its `focus()` are deliberate, not `autofocus`: Chromium
  focuses no dialog that has autofocus itself, so the Exit button would take
  focus and Enter would exit at once.
-->
<!--
  a11y_no_noninteractive_element_interactions is intentional: the overlay gets
  pointer + keyboard handlers because it IS the player surface. Click events
  now have a keyboard equivalent via `onkeydown={handleKey}` so we no longer
  suppress a11y_click_events_have_key_events.
-->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog
  class="immersive"
  bind:this={overlayEl}
  {@attach modal}
  tabindex="-1"
  onpointermove={handlePointerMove}
  onclick={handleClick}
  onkeydown={handleKey}
  oncancel={handleCancel}
  aria-label={title ? `Immersive audio shader — ${title}` : 'Immersive audio shader player'}
>
  <canvas bind:this={canvasEl} class="immersive__canvas"></canvas>

  <!-- Live region for renderer loading/error — ref 05 §"Media elements" §4. -->
  <MediaLiveRegion
    loading={!rendererReady && !rendererError}
    error={rendererError}
    loadingLabel="Loading immersive shader…"
    class="immersive__status"
  />

  <!-- Controls overlay -->
  <div class="immersive__controls" class:visible={controlsVisible}>
    <!-- Close button -->
    <button type="button" class="immersive__close" onclick={onclose} aria-label="Exit immersive mode">
      <XIcon size={24} />
    </button>

    <!-- Bottom bar -->
    <div class="immersive__bar">
      <!--
        Seek slider — ref 05 §4 + §"Media elements" §6. Arrow keys seek ±5s
        (Shift = fine ±1s), Home/End = start/end. stopPropagation prevents
        the overlay-level handleKey from also seeking on the same keystroke.
      -->
      <div
        class="immersive__seek"
        role="slider"
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        aria-valuetext="{formatTime(currentTime)} of {formatTime(duration)}"
        tabindex={0}
        onpointerdown={handleSeek}
        onkeydown={handleSeekKey}
      >
        <div class="immersive__seek-fill" style:width="{seekProgress}%"></div>
      </div>

      <div class="immersive__bar-inner">
        <button type="button" class="immersive__btn" onclick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
          {#if isPlaying}
            <PauseIcon size={22} />
          {:else}
            <PlayIcon size={22} />
          {/if}
        </button>

        <span class="immersive__time">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>

        <div class="immersive__spacer"></div>

        <button type="button" class="immersive__btn" onclick={toggleMute} aria-label={isMuted ? 'Unmute' : 'Mute'}>
          {#if isMuted}
            <VolumeXIcon size={20} />
          {:else}
            <Volume2Icon size={20} />
          {/if}
        </button>

        <button type="button" class="immersive__btn immersive__btn--close" onclick={onclose} aria-label="Exit">
          Exit
        </button>
      </div>
    </div>
  </div>
</dialog>

<style>
  /* The whole screen. The top layer stacks it, so it needs no z-index; the
     resets undo the dialog's own box (border, padding, centred, capped). */
  .immersive {
    position: fixed;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    max-inline-size: none;
    max-block-size: none;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: hidden;
    color: inherit;
    background: var(--color-neutral-950, #000);
    cursor: none;
    /* Remove programmatic-focus outline; :focus-visible below handles real keyboard focus. */
    outline: none;
  }

  .immersive::backdrop {
    background: transparent;
  }

  .immersive:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(var(--border-width-thick) * -2);
  }

  .immersive:hover {
    cursor: default;
  }

  /* Portaled live region — visually out-of-flow; only SR sees it. */
  :global(.immersive__status) {
    position: absolute;
    inset: auto 0 auto 0;
    pointer-events: none;
  }

  .immersive__canvas {
    display: block;
    width: 100%;
    height: 100%;
  }

  .immersive__controls {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    opacity: 0;
    transition: opacity var(--duration-slow) var(--ease-default);
    pointer-events: none;
  }

  .immersive__controls.visible {
    opacity: 1;
    pointer-events: auto;
  }

  .immersive__close {
    position: absolute;
    top: var(--space-4);
    right: var(--space-4);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-2);
    background: var(--color-player-overlay);
    border: none;
    border-radius: var(--radius-full);
    color: var(--color-player-text);
    cursor: pointer;
    backdrop-filter: blur(var(--blur-md));
    transition: background var(--duration-fast) var(--ease-default);
  }

  .immersive__close:hover {
    background: var(--color-player-overlay-heavy);
  }

  .immersive__close:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .immersive__bar {
    margin-top: auto;
    background: linear-gradient(transparent, var(--color-player-overlay));
    padding: 0 var(--space-4) var(--space-4);
  }

  .immersive__seek {
    width: 100%;
    height: var(--space-1-5);
    background: var(--color-player-surface-hover);
    border-radius: var(--radius-xs);
    cursor: pointer;
    margin-bottom: var(--space-3);
    position: relative;
  }

  .immersive__seek:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .immersive__seek-fill {
    height: 100%;
    background: var(--color-brand-primary, var(--color-primary-500));
    border-radius: var(--radius-xs);
    transition: width var(--duration-fast) linear;
  }

  .immersive__bar-inner {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .immersive__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-2);
    background: var(--color-player-surface);
    border: none;
    border-radius: var(--radius-full);
    color: var(--color-player-text);
    cursor: pointer;
    backdrop-filter: blur(var(--blur-sm));
    transition: background var(--duration-fast) var(--ease-default);
  }

  .immersive__btn:hover {
    background: var(--color-player-surface-active);
  }

  .immersive__btn:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .immersive__btn--close {
    border-radius: var(--radius-md);
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
  }

  .immersive__btn--close:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .immersive__time {
    font-size: var(--text-sm);
    color: var(--color-player-text-secondary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .immersive__spacer {
    flex: 1;
  }

  /* Reduced-motion guard (ref 05 §"Media elements" §5). The shader canvas itself
     is animation regardless — we only silence control-surface transitions. */
  @media (prefers-reduced-motion: reduce) {
    .immersive__controls,
    .immersive__close,
    .immersive__btn,
    .immersive__seek-fill {
      transition: none;
    }
  }
</style>
