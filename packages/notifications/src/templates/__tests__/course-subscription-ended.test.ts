/**
 * The email to somebody whose plan ended for a course that isn't sold so any
 * more: the seed's words against its tokens and its data's schema. The renderer
 * leaves a token that isn't on the list blank.
 */
import { readFileSync } from 'node:fs';
import { templateDataSchemas } from '@codex/validation';
import { expect, it } from 'vitest';
import {
  getAllowedTokens,
  getTokensThatMayRenderBlank,
  renderTemplate,
} from '../renderer';

const NAME = 'course-subscription-ended';
const SEED = readFileSync(
  new URL(
    '../../../../database/scripts/seed-email-templates.ts',
    import.meta.url
  ),
  'utf8'
);
const entry = SEED.slice(SEED.indexOf(`name: '${NAME}'`)).split('\n  },')[0];
const words = {
  subject: /subject: '([^']*)'/.exec(entry ?? '')?.[1] ?? '',
  html: /htmlBody: `([^`]*)`/.exec(entry ?? '')?.[1] ?? '',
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
