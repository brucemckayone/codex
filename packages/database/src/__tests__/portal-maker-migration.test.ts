/**
 * 0143, by its words: a membership row that was there before says nothing of
 * when it began (NULL), and is read as older than anything. The generator
 * writes one statement, a column with its default, which would have given each
 * of them the day of the migration instead.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const statements = readFileSync(
  new URL('../migrations/0143_portal_maker.sql', import.meta.url),
  'utf8'
)
  .replace(/^--(?!>).*$/gm, '')
  .split('--> statement-breakpoint')
  .map((statement) => statement.trim());

it('gives no membership row that was there a day of its own', () => {
  const added = statements.findIndex((s) =>
    s.startsWith('ALTER TABLE "course_tier_access" ADD COLUMN "created_at"')
  );
  expect(statements[added]).toBe(
    'ALTER TABLE "course_tier_access" ADD COLUMN "created_at" timestamp with time zone;'
  );
  expect(statements[added + 1]).toBe(
    'ALTER TABLE "course_tier_access" ALTER COLUMN "created_at" SET DEFAULT now();'
  );
});

it('changes nothing that is there: it adds, and re-cuts one index', () => {
  for (const statement of statements.filter(Boolean)) {
    expect(statement).toMatch(
      /^(?:CREATE TABLE|CREATE (?:UNIQUE )?INDEX|ALTER TABLE "\w+" (?:ADD (?:COLUMN|CONSTRAINT)|ALTER COLUMN "created_at" SET DEFAULT)|DROP INDEX "uq_course_stages_course_sort")/
    );
  }
});
