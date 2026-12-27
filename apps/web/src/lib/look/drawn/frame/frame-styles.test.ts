// @vitest-environment node
/**
 * Three things only the frame's stylesheets decide, read from the files: jsdom
 * has no media or container queries, and what they look like is checked in a
 * browser.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

interface Rule {
  /** The at-rules it stands in, the outermost first. */
  within: string[];
  selector: string;
  body: string;
}

/** Every plain rule of a stylesheet. Enough for these files: no strings with braces. */
function rulesOf(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: Rule[] = [];
  const within: string[] = [];
  let head = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') {
      const name = head.trim().replace(/\s+/g, ' ');
      head = '';
      if (name.startsWith('@')) within.push(name);
      else {
        const end = text.indexOf('}', i);
        rules.push({
          within: [...within],
          selector: name,
          body: text.slice(i + 1, end),
        });
        i = end;
      }
    } else if (c === '}') {
      within.pop();
      head = '';
    } else if (c === ';' && head.trim().startsWith('@')) head = '';
    else head += c;
  }
  return rules;
}
const read = (...path: string[]) =>
  readFileSync(join(import.meta.dirname, ...path), 'utf8');
const RULES = rulesOf(read('..', 'styles', 'frame.css'));
/** Classes and attributes: how strong a selector is, where neither has an id. */
const strength = (selector: string) =>
  (selector.match(/\.[\w-]+|\[[^\]]+\]/g) ?? []).length;
const says = (rule: Rule, property: string) =>
  new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`).exec(rule.body)?.[1];

describe('the folded panel', () => {
  const folded = RULES.filter((rule) =>
    rule.within.some((at) => at.startsWith('@container panel'))
  );

  it('keeps its button on a touch screen, which has no other way in', () => {
    const hides = RULES.filter(
      (rule) =>
        rule.selector.includes('.dr-panel__fold') &&
        says(rule, 'display') === 'none'
    );
    expect(hides).toHaveLength(1);
    expect(hides[0]?.within).toContain('@media (hover: hover)');
  });

  it('gives a payment’s dot a whole finger’s room', () => {
    const due = folded.filter((rule) =>
      rule.selector.includes('.dr-panel__due')
    );
    expect(due.length).toBeGreaterThan(0);
    // Its 44px are its own, everywhere: nothing folded makes it smaller.
    for (const rule of due)
      expect([says(rule, 'width'), says(rule, 'height')]).toEqual([
        undefined,
        undefined,
      ]);
    const own = RULES.find(
      (rule) => rule.selector === '.dr-panel__due' && !rule.within.length
    );
    expect(own && [says(own, 'width'), says(own, 'height')]).toEqual([
      'var(--tap)',
      'var(--tap)',
    ]);
  });
});

it('a page’s pinned row is told how tall the drawn bar is, over the layout’s own word', () => {
  const layout = read('../../../../routes/_org/[slug]/+layout.svelte').replace(
    /^[\s\S]*<style>/,
    ''
  );
  const theirs = rulesOf(layout).filter((rule) => says(rule, '--frame-top-h'));
  const ours = RULES.filter((rule) => says(rule, '--frame-top-h'));
  expect(theirs.length).toBeGreaterThan(0);
  expect(ours.map((rule) => says(rule, '--frame-top-h'))).toEqual([
    'var(--bar)',
  ]);
  // Svelte adds a class of its own to each of the layout's, and they come later.
  const strongest = Math.max(...theirs.map((rule) => strength(rule.selector)));
  expect(strength(ours[0]?.selector ?? '')).toBeGreaterThan(strongest + 1);
});

describe('what plays, on a phone', () => {
  const DOCK = rulesOf(read('..', 'styles', 'dock.css'));
  const phone = (selector: string) =>
    DOCK.filter(
      (rule) =>
        rule.selector === selector &&
        rule.within.some((at) => at.includes('max-width: 63.99rem'))
    );
  const said = (selector: string, property: string) =>
    phone(selector)
      .map((rule) => says(rule, property))
      .filter((value) => value !== undefined);

  it('stands in a slot with a height, for it and a banner fill what they are given', () => {
    expect(said('.dr-slot', 'height')).toEqual(['var(--s)']);
    const computer = DOCK.filter(
      (rule) =>
        rule.selector === '.dr-slot' &&
        rule.within.includes('@media (min-width: 64rem)')
    );
    expect(computer.map((rule) => says(rule, 'height'))).toEqual(['2.75rem']);
  });

  it('has the kinds’ height beside them', () => {
    const slot = '.dr-foot[data-kinds]:not([data-small]) .dr-slot';
    expect(said(slot, 'height')).toEqual(
      said('.dr-foot[data-kinds] .dr-act__parts', 'height')
    );
    expect(said(slot, 'height')).toEqual(['2.75rem']);
  });

  it('is not under Search, which takes a press only where it is seen', () => {
    expect(said('.dr-dock__find', 'pointer-events')).toEqual(['none']);
    expect(said('.dr-dock__find::before', 'pointer-events')).toEqual(['auto']);
  });

  it('gives Pause and Stop a finger’s room, past what is seen of them', () => {
    const player = rulesOf(
      read('../../../components/player/NowPlaying.svelte').replace(
        /^[\s\S]*<style>/,
        ''
      )
    );
    const room = player.find(
      (rule) => rule.selector === '.np--slot .np__btn::after'
    );
    expect(room && says(room, 'inset')).toContain('--tap-target-min');
  });

  it('leaves each kind a finger’s width', () => {
    expect(said('.dr-foot[data-kinds] .dr-act__a', 'min-width')).toEqual([
      'var(--tap)',
    ]);
  });
});
