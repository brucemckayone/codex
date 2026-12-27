/**
 * Every read of a portal's practice list says which it means: what is on
 * offer, or what somebody keeps (`../portal-practices.ts`). A read that says
 * neither would list a practice that was taken out, or take it from a buyer,
 * and no type would tell. So each file that reads the tables is held to it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { entitlements } from '../../schema/entitlements';
import {
  practiceKeptSince,
  practiceOnOffer,
  practiceTakenOutAt,
  stageOnOffer,
} from '../portal-practices';

const ROOT = join(import.meta.dirname, '../../../../..');

/** The source files of a package's or a worker's `src`, its tests left out. */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return ['__tests__', 'migrations', 'schema', 'node_modules'].includes(
        entry.name
      )
        ? []
        : sources(path);
    }
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')
      ? [path]
      : [];
  });
}

/** What a file does, without what it says about it. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const files = ['packages', 'workers'].flatMap((group) =>
  readdirSync(join(ROOT, group), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const src = join(ROOT, group, entry.name, 'src');
      try {
        return sources(src);
      } catch {
        return [];
      }
    })
);

const reading = (table: RegExp) =>
  files
    .map((path) => ({ file: relative(ROOT, path), text: code(path) }))
    .filter(({ text }) => table.test(text));

describe('a practice taken out of a portal', () => {
  it('is thought of by every file that reads the practice list', () => {
    const readers = reading(
      /(?:from|Join)\(\s*stagePractices\b|FROM \$\{stagePractices\}|\bstage_practices\b/
    ).filter(({ file }) => !file.endsWith('utils/portal-practices.ts'));
    // Twelve files, one of which only builds the others' query.
    expect(readers.length).toBeGreaterThan(10);
    const silent = readers.filter(
      ({ text }) =>
        !/\b(?:practiceOnOffer|practiceKeptSince|practiceTakenOutAt|onOfferOrKeptBy|readOnOfferOrKept)\(/.test(
          text
        )
    );
    expect(silent.map(({ file }) => file)).toEqual([]);
  });

  it('is thought of by every file that reads what a membership opens', () => {
    const readers = reading(
      /(?:from|Join)\(\s*courseTierAccess\b|FROM \$\{courseTierAccess\}|\bcourse_tier_access\b/
    );
    expect(readers.length).toBeGreaterThan(5);
    const silent = readers.filter(
      ({ text }) =>
        !/\bremovedAt\b|\bremoved_at\b|\bmembership(?:StillOpens|Opens)\(/.test(
          text
        )
    );
    expect(silent.map(({ file }) => file)).toEqual([]);
  });
});

describe('the rule itself', () => {
  const said = (fragment: Parameters<PgDialect['sqlToQuery']>[0]) =>
    new PgDialect().sqlToQuery(fragment).sql;

  it('asks both the practice and the stage it stands in', () => {
    expect(said(practiceOnOffer())).toBe(
      '("stage_practices"."retired_at" IS NULL AND "course_stages"."retired_at" IS NULL)'
    );
    expect(said(practiceTakenOutAt())).toBe(
      'LEAST("stage_practices"."retired_at", "course_stages"."retired_at")'
    );
    expect(said(stageOnOffer())).toBe(
      '("course_stages"."deleted_at" IS NULL AND "course_stages"."retired_at" IS NULL)'
    );
  });

  it('gives the same moment to the person', () => {
    expect(said(practiceKeptSince(entitlements.grantedAt))).toContain(
      '"entitlements"."granted_at" <= LEAST('
    );
  });
});
