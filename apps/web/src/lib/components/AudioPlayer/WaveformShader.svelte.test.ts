/**
 * The audio player's moving background (Codex-4mxee.10.6). Inside an org the
 * page lends its one WebGL context (the org's ShaderHero); a second one here
 * broke lane A's count on a recording's page (probe-e10d, 16 Dec: two
 * contexts, the waveform's drawn every frame behind the immersive view). H's
 * recording is its cover over its own blur, nothing moving: so while a
 * context is lent this one makes none, and shows its art layer alone.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { lendContext } from '$lib/components/ui/ShaderHero/lent-context';
import WaveformShader from './WaveformShader.svelte';

let component: ReturnType<typeof mount> | null = null;

function asked(): string[] {
  const types: string[] = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
    type: string
  ) => {
    types.push(type);
    return null;
  }) as unknown as HTMLCanvasElement['getContext']);
  vi.stubGlobal(
    'matchMedia',
    () =>
      ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList
  );
  vi.stubGlobal('requestAnimationFrame', () => 1);
  return types;
}

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('WaveformShader: the page’s one context', () => {
  test('outside an org (nothing lent) it makes its own, as before', () => {
    const types = asked();
    component = mount(WaveformShader, { target: document.body, props: {} });
    flushSync();
    expect(types).toContain('webgl2');
  });

  test('while a context is lent it makes none: the art layer alone', () => {
    const types = asked();
    const lender = lendContext({
      isContextLost: () => false,
    } as unknown as WebGL2RenderingContext);
    try {
      component = mount(WaveformShader, { target: document.body, props: {} });
      flushSync();
      expect(types).not.toContain('webgl2');
      expect(
        document.querySelector('.waveform-shader')?.hasAttribute('data-still')
      ).toBe(true);
    } finally {
      lender.release();
    }
  });
});
