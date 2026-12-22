#!/usr/bin/env node
/**
 * The words stay byte-identical across a Paraglide change (Codex-4mxee.10.16).
 *
 * Compares two COMPILED catalogues (Paraglide output folders, each with its
 * `messages.js`): every message key must exist in both, and every call must
 * return the same string. A key with no `{name}` in messages/en.json is called
 * with no params; a key with params is called twice, every param first as the
 * string `<name>` and then as the number 7, so a change in how a value is
 * written into the text shows. Missing keys, extra keys, a throw or one
 * different character fails.
 *
 * Usage (from apps/web):
 *   node scripts/check-message-words.mjs --old <dir> --new <dir> [--messages messages/en.json]
 *
 * It reads both output shapes: Paraglide 1.x (`messages.js` exports one function
 * per message) and 3.x (`messages.js` also exports the `m` namespace). For the
 * 1.x -> 3.x upgrade, `--old` is a copy of the 1.x src/paraglide taken before the
 * upgrade, and `--new` is what `vite build` compiles (.svelte-kit/paraglide), the
 * output the site ships; run it on src/paraglide too, which dev and the unit
 * tests read.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { isEntrypoint } from '../../../scripts/checks/is-entrypoint.mjs';

const PLACEHOLDER = /\{([A-Za-z_$][\w$]*)\}/g;

/** The `{name}` params of each message, from the source catalogue. */
export function paramsByKey(sourceMessages) {
  const out = new Map();
  for (const [key, value] of Object.entries(sourceMessages)) {
    if (key === '$schema' || typeof value !== 'string') continue;
    out.set(key, [
      ...new Set([...value.matchAll(PLACEHOLDER)].map((p) => p[1])),
    ]);
  }
  return out;
}

/** The message functions of a compiled catalogue, by key. */
export async function loadCatalogue(dir) {
  const mod = await import(
    pathToFileURL(join(resolve(dir), 'messages.js')).href
  );
  const namespace = mod.m ?? mod;
  const fns = new Map();
  for (const [key, value] of Object.entries(namespace)) {
    if (typeof value === 'function') fns.set(key, value);
  }
  return fns;
}

function call(fn, params) {
  try {
    return { text: fn(params) };
  } catch (error) {
    return { threw: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Every difference between two catalogues: `{ key, why }`, sorted by key.
 * `params` is paramsByKey() of the source; a key the source lacks is called
 * with no params.
 */
export function compareCatalogues(oldFns, newFns, params) {
  const diffs = [];
  let calls = 0;
  for (const key of [...new Set([...oldFns.keys(), ...newFns.keys()])].sort()) {
    const before = oldFns.get(key);
    const after = newFns.get(key);
    if (!before || !after) {
      diffs.push({
        key,
        why: before
          ? 'missing from the new catalogue'
          : 'missing from the old catalogue',
      });
      continue;
    }
    const names = params.get(key) ?? [];
    const runs =
      names.length === 0
        ? [undefined]
        : [
            Object.fromEntries(names.map((n) => [n, `<${n}>`])),
            Object.fromEntries(names.map((n) => [n, 7])),
          ];
    for (const args of runs) {
      calls += 1;
      const a = call(before, args);
      const b = call(after, args);
      if (a.threw || b.threw || a.text !== b.text) {
        diffs.push({
          key,
          why: `with ${JSON.stringify(args ?? {})}: old ${JSON.stringify(a.threw ? `threw ${a.threw}` : a.text)}, new ${JSON.stringify(b.threw ? `threw ${b.threw}` : b.text)}`,
        });
      }
    }
  }
  return { diffs, calls, keys: Math.max(oldFns.size, newFns.size) };
}

function argValue(args, name) {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

async function main() {
  const args = process.argv.slice(2);
  const oldDir = argValue(args, '--old');
  const newDir = argValue(args, '--new');
  const messages = argValue(args, '--messages') ?? 'messages/en.json';
  if (!oldDir || !newDir) {
    console.error(
      'Usage: node scripts/check-message-words.mjs --old <dir> --new <dir> [--messages messages/en.json]'
    );
    process.exit(2);
  }
  const params = paramsByKey(JSON.parse(readFileSync(messages, 'utf8')));
  const [oldFns, newFns] = await Promise.all([
    loadCatalogue(oldDir),
    loadCatalogue(newDir),
  ]);
  if (oldFns.size === 0 || newFns.size === 0) {
    console.error(
      `Message words: a catalogue has no messages (old ${oldFns.size}, new ${newFns.size}). Failing closed.`
    );
    process.exit(1);
  }
  const { diffs, calls, keys } = compareCatalogues(oldFns, newFns, params);
  if (diffs.length > 0) {
    console.error(
      `Message words differ: ${diffs.length} difference(s) over ${keys} keys.\n`
    );
    for (const d of diffs.slice(0, 40)) console.error(`  ${d.key}: ${d.why}`);
    if (diffs.length > 40) console.error(`  ... and ${diffs.length - 40} more`);
    process.exit(1);
  }
  console.log(
    `OK: ${keys} keys, ${calls} calls, every output identical (old ${oldDir}, new ${newDir}).`
  );
}

if (isEntrypoint(import.meta.url)) await main();
