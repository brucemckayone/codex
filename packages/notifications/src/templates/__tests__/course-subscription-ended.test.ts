/**
 * The email to somebody whose plan ended for a course that isn't sold so any
 * more: the seed's words against its tokens and its data's schema. The renderer
 * leaves a token that isn't on the list blank.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { templateDataSchemas } from '@codex/validation';
import { expect, it } from 'vitest';
import {
  getAllowedTokens,
  getTokensThatMayRenderBlank,
  renderTemplate,
} from '../renderer';

const NAME = 'course-subscription-ended';
const scripts = new URL('../../../../database/scripts/', import.meta.url);
const SEED = readFileSync(new URL('seed-email-templates.ts', scripts), 'utf8');
// By its path: the scripts are outside what this package typechecks.
const { MEMBER_LETTERS } = (await import(
  fileURLToPath(new URL('member-letters.ts', scripts))
)) as { MEMBER_LETTERS: Record<string, string> };
const entry = SEED.slice(SEED.indexOf(`name: '${NAME}'`)).split('\n  },')[0];
const words = {
  subject: /subject: '([^']*)'/.exec(entry ?? '')?.[1] ?? '',
  html: MEMBER_LETTERS[NAME] ?? '',
  text: /textBody: `([^`]*)`/.exec(entry ?? '')?.[1] ?? '',
};
const DATA = {
  userName: 'Ellen',
  courseTitle: 'Quiet water',
  orgName: 'Hollow Oak',
  spaceUrl: 'https://hollow-oak.example.test/',
};
const tokensIn = (text: string) =>
  [...text.matchAll(/\{\{(\w+)\}\}/g)].map(([, token]) => token ?? '');

it('names what it is sent, and nothing else', () => {
  expect(entry).toContain(`htmlBody: MEMBER_LETTERS['${NAME}']`);
  expect(templateDataSchemas[NAME].parse(DATA)).toEqual(DATA);
  const allowed = getAllowedTokens(NAME);
  for (const text of Object.values(words)) {
    expect(text).not.toBe('');
    for (const token of tokensIn(text)) expect(allowed).toContain(token);
  }
  for (const token of Object.keys(DATA)) {
    expect(tokensIn(words.html)).toContain(token);
    expect(tokensIn(words.text)).toContain(token);
  }
  expect(getTokensThatMayRenderBlank(NAME)).toEqual([]);
});

it('says that it ended, and never to resubscribe', () => {
  const { content } = renderTemplate({
    template: words.text,
    data: DATA,
    allowedTokens: getAllowedTokens(NAME),
  });
  expect(content).toContain('Your subscription to Quiet water has ended');
  expect(content).toContain('https://hollow-oak.example.test/');
  expect(content).not.toMatch(/resubscribe/i);
});
