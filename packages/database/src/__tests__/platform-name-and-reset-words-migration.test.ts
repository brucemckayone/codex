/**
 * Migration 0142: a space's contact settings start under the platform's own
 * name, and the email for a new password says that its link works once and for
 * an hour.
 *
 * Runs the migration's own UPDATEs against real rows inside ONE transaction
 * that is always rolled back. Its ALTER is not run there: it would hold the
 * table until the rollback. The default it sets is read from a row made
 * without a name.
 *
 * Real DB. Skips when DB_METHOD is not configured.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLATFORM_NAME } from '@codex/constants';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

const HAS_DB = ['LOCAL_PROXY', 'NEON_BRANCH'].includes(
  process.env.DB_METHOD || ''
);

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(path.resolve(here, file), 'utf8');
const MIGRATION = read('../migrations/0142_platform_name_and_reset_words.sql');
const SEED = read('../../scripts/seed-email-templates.ts');

const TEMPLATE = 'password-reset';
const OLD = 'This link expires in {{expiryHours}} hours.';
const NEW =
  'You can use this link once, and it stops working after {{expiryHours}} hour.';

/** The seed's own two bodies for a template. */
function seeded(name: string): { htmlBody: string; textBody: string } {
  const start = SEED.indexOf(`name: '${name}'`);
  const entry = SEED.slice(start, SEED.indexOf('\n  },', start));
  const htmlBody = /htmlBody: `([^`]*)`/.exec(entry)?.[1];
  const textBody = /textBody: `([^`]*)`/.exec(entry)?.[1];
  if (start < 0 || !htmlBody || !textBody) throw new Error(`no seed: ${name}`);
  return { htmlBody, textBody };
}

/** Thrown to roll the transaction back once the rows are read. */
class Rollback extends Error {}

describe('0142: the platform’s name, and the words of the email for a new password', () => {
  it('the seed says it already, so a new database needs no migration', () => {
    const { htmlBody, textBody } = seeded(TEMPLATE);
    for (const body of [htmlBody, textBody]) {
      expect(body).toContain(NEW);
      expect(body).not.toContain(OLD);
    }
  });

  it.skipIf(!HAS_DB)(
    'rewords what is ours, word for word, and leaves what somebody wrote',
    async () => {
      const { dbWs } = await import('../index');
      const {
        contactSettings,
        emailTemplates,
        organizations,
        platformSettings,
      } = await import('../schema');
      const stamp = new Date('2020-01-01T00:00:00Z');
      const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const now = seeded(TEMPLATE);
      const then = {
        htmlBody: now.htmlBody.replace(NEW, OLD),
        textBody: now.textBody.replace(NEW, OLD),
      };
      // Ours but for one word: the whole of it is somebody's now.
      const touched = {
        htmlBody: then.htmlBody.replace('Hi {{userName}}', 'Dear {{userName}}'),
        textBody: then.textBody,
      };
      const touchedText = {
        htmlBody: then.htmlBody,
        textBody: `${then.textBody}\n\nWith love`,
      };

      let names: Record<string, string> = {};
      const words: Record<string, { htmlBody: string; textBody: string }> = {};
      const written: Record<string, boolean> = {};
      try {
        await dbWs.transaction(async (tx) => {
          const orgs = await tx
            .insert(organizations)
            .values(
              ['old', 'own', 'new', 'untouched'].map((what) => ({
                name: `Name ${what}`,
                slug: `name-${what}-${suffix}`,
              }))
            )
            .returning({ id: organizations.id });
          const [old, own, fresh, untouched] = orgs.map(({ id }) => id);
          if (!old || !own || !fresh || !untouched) {
            throw new Error('no spaces');
          }
          await tx
            .insert(platformSettings)
            .values(orgs.map(({ id }) => ({ organizationId: id })));
          await tx
            .insert(contactSettings)
            .values([
              { organizationId: old, platformName: 'Codex Platform' },
              { organizationId: own, platformName: 'Codex Platform Studio' },
              { organizationId: fresh },
            ]);

          // The real global row steps aside: one live row a name and scope.
          await tx
            .update(emailTemplates)
            .set({ deletedAt: new Date() })
            .where(
              and(
                inArray(emailTemplates.name, [TEMPLATE, 'email-verification']),
                eq(emailTemplates.scope, 'global'),
                isNull(emailTemplates.deletedAt)
              )
            );
          const row = {
            name: TEMPLATE,
            subject: 'Reset your password',
            status: 'active' as const,
            scope: 'global' as const,
            updatedAt: stamp,
          };
          const at = (organizationId: string) => ({
            scope: 'organization' as const,
            organizationId,
          });
          const made = await tx
            .insert(emailTemplates)
            .values([
              { ...row, ...then },
              { ...row, ...touched, ...at(old) },
              { ...row, ...touchedText, ...at(own) },
              { ...row, ...then, subject: 'A new password', ...at(fresh) },
              // A space's copy nobody has touched is still ours.
              { ...row, ...then, ...at(untouched) },
              { ...row, ...then, deletedAt: stamp },
              // Another email with the same sentence, which is right there: 24.
              { ...row, ...then, name: 'email-verification' },
            ])
            .returning({ id: emailTemplates.id });
          const kinds = [
            'stock',
            'touched',
            'touchedText',
            'touchedSubject',
            'copy',
            'deleted',
            'other',
          ];

          const updates = MIGRATION.split('--> statement-breakpoint').filter(
            (statement) => /^UPDATE /m.test(statement)
          );
          expect(updates).toHaveLength(2);
          for (const update of updates) await tx.execute(sql.raw(update));
          // Again, as if by mistake: nothing is left to change.
          for (const update of updates) await tx.execute(sql.raw(update));

          const contacts = await tx
            .select()
            .from(contactSettings)
            .where(inArray(contactSettings.organizationId, [old, own, fresh]));
          names = Object.fromEntries(
            contacts.map((c) => [
              { [old]: 'old', [own]: 'own', [fresh]: 'new' }[c.organizationId],
              c.platformName,
            ])
          );
          const emails = await tx
            .select()
            .from(emailTemplates)
            .where(
              inArray(
                emailTemplates.id,
                made.map(({ id }) => id)
              )
            );
          for (const { id, htmlBody, textBody, updatedAt } of emails) {
            const kind = kinds[made.findIndex((m) => m.id === id)] ?? '';
            words[kind] = { htmlBody, textBody };
            written[kind] = updatedAt.getTime() !== stamp.getTime();
          }
          throw new Rollback();
        });
      } catch (error) {
        if (!(error instanceof Rollback)) throw error;
      }

      expect(names).toEqual({
        old: PLATFORM_NAME,
        own: 'Codex Platform Studio',
        new: PLATFORM_NAME,
      });
      expect(words).toEqual({
        stock: now,
        touched,
        touchedText,
        touchedSubject: then,
        copy: now,
        deleted: then,
        other: then,
      });
      expect(written).toEqual({
        stock: true,
        touched: false,
        touchedText: false,
        touchedSubject: false,
        copy: true,
        deleted: false,
        other: false,
      });
    }
  );
});
