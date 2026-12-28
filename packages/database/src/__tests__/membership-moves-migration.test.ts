/**
 * 0145, by its words: it adds a table and a trigger beside a table that takes
 * payments. Nothing that is there is written or changed, and the trigger can
 * only add its own row.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const statements = readFileSync(
  new URL('../migrations/0145_membership_moves.sql', import.meta.url),
  'utf8'
)
  .replace(/^\s*--(?!>).*$/gm, '')
  .split('--> statement-breakpoint')
  .map((statement) => statement.trim());

it('changes nothing that is there', () => {
  for (const statement of statements)
    expect(statement).toMatch(
      /^(?:CREATE TABLE "membership_moves"|ALTER TABLE "membership_moves" ADD CONSTRAINT|CREATE INDEX "\w+" ON "membership_moves"|CREATE OR REPLACE FUNCTION record_membership_move|(?:DROP TRIGGER IF EXISTS|CREATE TRIGGER) trigger_record_membership_move)/
    );
});

it('has the trigger write one row, of its own table', () => {
  const [made] = statements.filter((s) => s.includes('LANGUAGE plpgsql'));
  expect(
    made?.match(/\b(?:INSERT|UPDATE|DELETE|SELECT|RAISE)\b[^;]*/g)
  ).toEqual([
    'INSERT INTO membership_moves (subscription_id, from_tier_id)\n  VALUES (OLD.id, OLD.tier_id)',
  ]);
});
