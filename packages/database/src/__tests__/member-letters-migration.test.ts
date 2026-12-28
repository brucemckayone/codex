/**
 * Migration 0144: the letters to a space's members get their new look, where
 * the row is still ours word for word.
 *
 * Runs the migration's own UPDATEs against real rows inside ONE transaction
 * that is always rolled back.
 *
 * Real DB. Skips when DB_METHOD is not configured.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
// Every version the seed ever had of each letter before this, newest first.
import before from './letters-before-0144.json' with { type: 'json' };

const HAS_DB = ['LOCAL_PROXY', 'NEON_BRANCH'].includes(
  process.env.DB_METHOD || ''
);
const here = path.dirname(fileURLToPath(import.meta.url));
// By its path: the scripts are outside what this package typechecks.
const { MEMBER_LETTERS } = (await import(
  path.resolve(here, '../../scripts/member-letters.ts')
)) as { MEMBER_LETTERS: Record<keyof typeof before, string> };
const UPDATES = readFileSync(
  path.resolve(here, '../migrations/0144_member_letters.sql'),
  'utf8'
).split('--> statement-breakpoint');

type Name = keyof typeof before;
type Row = { subject: string; html: string; text: string };
const NAMES = Object.keys(before) as Name[];
/** Written after this migration: the seed puts them in as they are. */
const LATER = ['course-subscription-ended', 'space-closing'];
const newest = (name: Name): Row => {
  const [version] = before[name];
  if (!version) throw new Error(name);
  return version;
};

/** Thrown to roll the transaction back once the rows are read. */
class Rollback extends Error {}

describe('0144: the letters to a space’s members', () => {
  it('has one for each, and the seed’s own letter in it', () => {
    expect([...NAMES, ...LATER].sort()).toEqual(
      Object.keys(MEMBER_LETTERS).sort()
    );
    expect(UPDATES).toHaveLength(NAMES.length);
    for (const name of NAMES) {
      const update = UPDATES.find((u) => u.includes(`"name" = '${name}'`));
      expect(update, name).toContain(`$letter$${MEMBER_LETTERS[name]}$letter$`);
    }
  });

  it.skipIf(!HAS_DB)(
    'changes every version that is ours, and nothing somebody wrote in',
    async () => {
      const { dbWs } = await import('../index');
      const { emailTemplates } = await import('../schema');
      const stamp = new Date('2020-01-01T00:00:00Z');
      const wrong: string[] = [];

      try {
        await dbWs.transaction(async (tx) => {
          const live = and(
            inArray(emailTemplates.name, NAMES),
            eq(emailTemplates.scope, 'global'),
            isNull(emailTemplates.deletedAt)
          );
          /** What the migration, run twice over, leaves of these rows. */
          const leftOf = async (rows: [Name, Row][]) => {
            // The rows there now step aside: one live row a name and scope.
            await tx
              .update(emailTemplates)
              .set({ deletedAt: stamp })
              .where(live);
            await tx.insert(emailTemplates).values(
              rows.map(([name, { subject, html, text }]) => ({
                name,
                subject,
                htmlBody: html,
                textBody: text,
                status: 'active' as const,
                scope: 'global' as const,
                updatedAt: stamp,
              }))
            );
            for (const update of [...UPDATES, ...UPDATES]) {
              await tx.execute(sql.raw(update));
            }
            const left = await tx.select().from(emailTemplates).where(live);
            return new Map(left.map((row) => [row.name, row]));
          };

          for (const age of [0, 1, 2]) {
            const rows = NAMES.flatMap((name): [Name, Row][] => {
              const version = before[name][age];
              return version ? [[name, version]] : [];
            });
            if (rows.length === 0) continue;
            const left = await leftOf(rows);
            for (const [name] of rows) {
              const row = left.get(name);
              const now = newest(name);
              if (
                row?.htmlBody !== MEMBER_LETTERS[name] ||
                row.subject !== now.subject ||
                row.textBody !== now.text
              ) {
                wrong.push(`${name}: version ${age} is not the new letter`);
              }
            }
          }

          for (const part of ['subject', 'html', 'text'] as const) {
            const left = await leftOf(
              NAMES.map((name) => [
                name,
                { ...newest(name), [part]: `${newest(name)[part]} With love` },
              ])
            );
            for (const name of NAMES) {
              if (left.get(name)?.updatedAt.getTime() !== stamp.getTime()) {
                wrong.push(`${name}: written over somebody's ${part}`);
              }
            }
          }
          throw new Rollback();
        });
      } catch (error) {
        if (!(error instanceof Rollback)) throw error;
      }
      expect(wrong).toEqual([]);
    }
  );
});
