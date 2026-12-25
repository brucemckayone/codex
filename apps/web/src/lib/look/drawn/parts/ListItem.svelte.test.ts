/**
 * One drawn line of a list, as a keyboard, a screen reader and the phone's
 * sheet meet it: the title is a heading with the link in it, and nothing but
 * the title is in the link. That the press covers the line is seen in a browser.
 */
import { createRawSnippet } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import ListItem from './ListItem.svelte';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function draw(over: Record<string, unknown> = {}) {
  component = mount(ListItem, {
    target: document.body,
    props: {
      id: 'a',
      title: 'Drum Journey',
      href: '/content/a',
      image: null,
      kind: 'audio',
      say: 'Recording. Earlier today',
      ...over,
    } as never,
  });
  flushSync();
}
const link = () => document.querySelector<HTMLAnchorElement>('a[data-peek]');
const words = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim();

describe('a drawn line of a list', () => {
  it('is a heading with its link in it, and the sheet’s title is the title alone', () => {
    draw({ how: '£7.99 to keep' });
    expect(link()?.closest('h3')).not.toBeNull();
    expect(link()?.getAttribute('href')).toBe('/content/a');
    // PiecePeekHost takes the sheet's title from the link's words.
    expect(words(link())).toBe('Drum Journey');
    expect(document.querySelectorAll('a')).toHaveLength(1);
  });

  it('tells what it is and how it is had to whoever lands on the title', () => {
    draw({ how: '£7.99 to keep' });
    const told = document.getElementById(
      link()?.getAttribute('aria-describedby') ?? ''
    );
    expect(words(told)).toBe('Recording. Earlier today. £7.99 to keep');
    expect(told?.closest('a')).toBeNull();
  });

  it('is the heading the list needs', () => {
    draw({ level: 4 });
    expect(link()?.closest('h4')).not.toBeNull();
  });

  it('says how far they are, outside the link, and only when they have begun', () => {
    draw();
    expect(document.querySelector('[role="progressbar"]')).toBeNull();
    if (component) unmount(component);
    draw({ at: 0.4 });
    const place = document.querySelector('[role="progressbar"]');
    expect(place?.getAttribute('aria-valuenow')).toBe('40');
    expect(place?.getAttribute('aria-label')).toBe(
      m.card_progress_label({ title: 'Drum Journey' })
    );
    expect(place?.closest('a')).toBeNull();
  });

  it('keeps its picture and its menu in its own line, where the sheet looks for the picture', () => {
    draw({
      image: '/a.webp',
      menu: createRawSnippet(() => ({
        render: () => '<button class="it__b">More</button>',
      })),
    });
    const line = link()?.closest('li');
    expect(line?.querySelector('img')?.getAttribute('src')).toBe('/a.webp');
    const more = line?.querySelector('.it__b');
    expect(more?.closest('.it__a, a')).toBeNull();
    // Beside the pressed part and after it: `.it:has(> .it__b)` lays it out.
    expect(more?.parentElement).toBe(line);
  });
});
