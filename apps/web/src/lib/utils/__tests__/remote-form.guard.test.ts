/**
 * No form may lose the page when its request fails.
 *
 * Kit puts its error page in place of the whole page when a remote form's
 * request throws, whether the form was spread bare (`<form {...someForm}>`) or
 * its own callback let `submit()` throw. So a form is spread through
 * `keepPage` or `keepValuesOnSave`, and a callback of its own sends with
 * `sent` (or catches). This reads the source, since a new form has no test yet.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '../../..');

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith('.svelte') && !name.includes('.stories.'))
  .map((name) => join(SRC, name));

const withoutComments = (source: string) =>
  source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/[^\n]*/g, '$1');

/** Names that hold a remote form: imported from a remote, or one of its `.for(key)`. */
function formNames(source: string): Set<string> {
  const names = new Set<string>();
  for (const [, list] of source.matchAll(
    /import\s*\{([^}]*)\}\s*from\s*'[^']*\.remote'/g
  )) {
    for (const name of list.split(',')) {
      names.add(
        name
          .trim()
          .split(/\s+as\s+/)
          .pop() ?? ''
      );
    }
  }
  for (const [, name] of source.matchAll(
    /const\s+(\w+)\s*=[^;]*?\.for\([^;]*;/g
  )) {
    names.add(name);
  }
  return names;
}

function bareForms(source: string): string[] {
  const code = withoutComments(source);
  const names = formNames(code);
  const bare: string[] = [];
  for (const [tag] of code.matchAll(/<form\b(?:\{[^}]*\}|[^>{])*>/g)) {
    for (const [, name] of tag.matchAll(/\{\.\.\.(\w+)\}/g)) {
      // A form handed down as a prop is known by its name alone.
      if (names.has(name) || /Form$/.test(name)) bare.push(name);
    }
  }
  return bare;
}

function unguardedSends(source: string): number {
  const code = withoutComments(source);
  let count = 0;
  for (const { index } of code.matchAll(/\.enhance\(\s*async/g)) {
    const from = code.slice(index);
    const send = from.search(/\bsubmit\(\)/);
    const kept = from.search(/\bsent\(\s*submit\b/);
    const caught = from.search(/\btry\s*\{/);
    if (send === -1 || (kept !== -1 && kept < send)) continue;
    if (caught === -1 || caught > send) count++;
  }
  return count;
}

describe('every remote form keeps the page when its request fails', () => {
  it('finds the wrong ones, so a clean run means something', () => {
    const wrong = `<script>import { a, saveForm } from '$lib/remote/x.remote';
      const mine = $derived(id ? a.for(id) : null);
      const b = saveForm.enhance(async ({ submit }) => { await submit(); });</script>
      <form {...a}></form><form
        bind:this={el}
        {...uploadForm}
        class="x"></form><form {...mine}></form><form {...b}></form>`;
    expect(bareForms(wrong)).toEqual(['a', 'uploadForm', 'mine']);
    expect(unguardedSends(wrong)).toBe(1);
    expect(
      unguardedSends(
        'f.enhance(async ({ submit }) => { try { await submit(); } catch {} })'
      )
    ).toBe(0);
    expect(
      unguardedSends('f.enhance(async ({ submit }) => { await sent(submit); })')
    ).toBe(0);
  });

  it('and none is left in the app', () => {
    expect(files.length).toBeGreaterThan(300);
    const found = files.flatMap((file) => {
      const source = readFileSync(file, 'utf8');
      const where = relative(SRC, file);
      const sends = unguardedSends(source);
      return [
        ...bareForms(source).map((name) => `${where}: {...${name}}`),
        ...(sends ? [`${where}: ${sends} bare submit()`] : []),
      ];
    });
    expect(found).toEqual([]);
  });
});
