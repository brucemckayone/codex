/**
 * The portal card on its world, by card style (Codex-4mxee.10.3; prototype H
 * round B2): the one shared portal card, drawn under an org's card style the
 * way the org layout sets it. Markup only: what is drawn, and its likeness,
 * are the lane's pairs and probe.
 */
import type { CardStyle } from '@codex/validation';
import { afterEach, describe, expect, test } from 'vitest';
import type { JourneyEntryCardProps } from '$lib/components/journeys/journey-entry-card';
import CardStyleHarness from '$lib/components/ui/StyledCard/CardStyleHarness.test.svelte';
import { mount, unmount } from '$tests/utils/component-test-utils.svelte';

const PORTAL: JourneyEntryCardProps = {
  href: '/journeys/bone-deep',
  title: 'Bone Deep',
  kicker: 'A portal',
  coverImageUrl: 'https://cdn.example/courses/c1/cover/md.webp',
  stats: [
    { value: 3, label: 'stages', key: 'stages' },
    { value: 9, label: 'practices', key: 'practices' },
  ],
  priceCents: 8760,
};

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function portalUnder(
  style: CardStyle,
  journey: Partial<JourneyEntryCardProps> = {}
) {
  component = mount(CardStyleHarness, {
    target: document.body,
    props: { style, journey: { ...PORTAL, ...journey } },
  });
  return document.body.querySelector('.sc');
}

describe('a portal card stands on its world by card style', () => {
  test('smoke: a world canvas in the media box, under the cover', () => {
    const card = portalUnder('smoke');
    expect(card?.hasAttribute('data-cworld')).toBe(true);
    expect(card?.hasAttribute('data-ctint')).toBe(false);
    const media = card?.querySelector('.sc__media');
    const canvas = media?.querySelector('canvas.sc__world');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
    // After the cover's blur, before the cover: the world runs on under its foot.
    const parts = [...(media?.children ?? [])].map((el) => el.className);
    expect(parts.indexOf('sc__backdrop')).toBeLessThan(
      parts.indexOf('sc__world')
    );
    expect(parts.indexOf('sc__world')).toBeLessThan(parts.indexOf('sc__img'));
  });

  test('not drawn until its first frame lands: the style ground shows', () => {
    const card = portalUnder('glass-sheet');
    expect(card?.hasAttribute('data-cworld')).toBe(true);
    expect(card?.hasAttribute('data-cworld-drawn')).toBe(false);
  });

  test('a soft style: a tint, no canvas', () => {
    const card = portalUnder('soft');
    expect(card?.hasAttribute('data-ctint')).toBe(true);
    expect(card?.hasAttribute('data-cworld')).toBe(false);
    expect(card?.querySelector('canvas')).toBeNull();
  });

  test('a paper style: none', () => {
    const card = portalUnder('editorial');
    expect(card?.hasAttribute('data-cworld')).toBe(false);
    expect(card?.hasAttribute('data-ctint')).toBe(false);
    expect(card?.querySelector('canvas')).toBeNull();
  });

  test("the app's own Today card: none", () => {
    portalUnder('today');
    expect(document.body.querySelector('.jec')).not.toBeNull();
    expect(document.body.querySelector('canvas')).toBeNull();
  });

  test('a row card never carries one', () => {
    const card = portalUnder('smoke', { layout: 'row' });
    expect(card?.hasAttribute('data-cworld')).toBe(false);
    expect(card?.querySelector('canvas')).toBeNull();
  });

  test('the world it carries is the one chosen, Mist when none was', () => {
    expect(
      portalUnder('smoke', { world: 'night' })?.getAttribute('data-world')
    ).toBe('night');
    if (component) unmount(component);
    expect(portalUnder('smoke')?.getAttribute('data-world')).toBe('mist');
    if (component) unmount(component);
    expect(
      portalUnder('smoke', { world: 'no-such-world' })?.getAttribute(
        'data-world'
      )
    ).toBe('mist');
  });
});
