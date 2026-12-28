/**
 * Who may ask what of our servers, held to one table.
 *
 * It fails for an address without a line, for one that asks for something other
 * than its line says, for one that asks nobody's name and doesn't say what it
 * checks instead, and for a line whose address is gone.
 *
 * It doesn't show that a service looks for the right person or space: that
 * stays with each service's own tests.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NOT_SAID, type Read, readAddresses } from './read-addresses';

const ROOT = join(import.meta.dirname, '../../../../../..');
const TABLE = 'table.txt';

const table = new Map(
  readFileSync(join(import.meta.dirname, TABLE), 'utf8')
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))
    .map((line) => {
      const [name = '', demand = ''] = line.split(' | ');
      return [name, demand] as const;
    })
);

function faults({ addresses, unplaced }: Read): string[] {
  const seen = new Set<string>();
  const found = addresses.flatMap(({ name, demand, at }) => {
    if (seen.has(name)) return [`${name} is there twice (${at})`];
    seen.add(name);
    const line = table.get(name);
    if (line === undefined)
      return [
        `${name} has no line in ${TABLE} (${at}). It asks for: ${demand}`,
      ];
    if (demand === NOT_SAID)
      return /^not said: .+/.test(line)
        ? []
        : [`${name} should ask for "${line}" and asks for nothing (${at})`];
    return line === demand
      ? []
      : [`${name} should ask for "${line}" and asks for "${demand}" (${at})`];
  });
  return [
    ...found,
    ...unplaced.map((at) => `a procedure() with no address found (${at})`),
    ...[...table.keys()]
      .filter((name) => !seen.has(name))
      .map((name) => `${name} has a line in ${TABLE} and is gone`),
  ];
}

/** The servers as they are, with one fault planted. */
function plant(file: string, from: string, to: string): string[] {
  let planted = false;
  const read = readAddresses(ROOT, (path, text) => {
    if (path !== file || !text.includes(from)) return text;
    planted = true;
    return text.replace(from, to);
  });
  expect(planted, `nothing to plant in ${file}`).toBe(true);
  return faults(read);
}

describe('who may ask what of our servers', () => {
  it('sees a demand made weaker', () => {
    const seen = plant(
      'workers/organization-api/src/routes/tiers.ts',
      'requireOrgManagement: true',
      'requireOrgMembership: true'
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain(
      'organization-api POST /api/organizations/:id/tiers should ask for "signed in, owner or admin" and asks for "signed in, in the space"'
    );
  });

  it('sees an address with no demand', () => {
    const seen = plant(
      'workers/notifications-api/src/index.ts',
      "app.route('/internal'",
      "app.get('/api/planted', (c) => c.text(''));\napp.route('/internal'"
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain(
      `notifications-api GET /api/planted has no line in ${TABLE}`
    );
  });

  it('sees a demand taken away, and a procedure whose address it cannot find', () => {
    const file = 'workers/ecom-api/src/routes/fees.ts';
    expect(
      plant(file, "'/upcoming',\n  procedure(", "'/upcoming',\n  unasked(")
    ).toEqual([
      expect.stringContaining(
        'ecom-api GET /fees/upcoming should ask for "signed in" and asks for nothing'
      ),
    ]);
    expect(
      plant(
        file,
        'fees.get(',
        'const lost = [procedure({ handler })];\nfees.get('
      )
    ).toEqual([expect.stringContaining('a procedure() with no address found')]);
  });

  it('agrees with the table, each address and each demand', () => {
    const read = readAddresses(ROOT);
    expect(read.addresses.length).toBeGreaterThan(300);
    expect(faults(read)).toEqual([]);
  });
});
