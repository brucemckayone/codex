/**
 * Every method of today's builder that writes a portal asks first whether it is
 * the maker's (`builderWrites`). By the source, so that the next one is seen too:
 * one that forgot would write over what the maker keeps, and no error would say.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const source = readFileSync(
  new URL('../../course-journey-service.ts', import.meta.url),
  'utf8'
)
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');

/** The methods, by name, each up to the next. */
const methods = source
  .split(/^ {2}(?=(?:private )?(?:async )?\w+\()/m)
  .slice(1)
  .map((body) => ({
    name: body.match(/^(?:private )?(?:async )?(\w+)/)?.[1] ?? '',
    body,
  }));

const WRITES =
  /\.(?:update|insert|delete)\(\s*(?:courses|landingPages|courseStages|stagePractices|courseTierAccess)\s*\)|writePortalPicture\(/;

/** A new portal is nobody's yet, and the other is part of a write that asked. */
const NEED_NOT = ['createJourney', 'cascadeCourseFromPage'];

it('asks before each write', () => {
  const writing = methods.filter(({ body }) => WRITES.test(body));
  expect(writing.length).toBeGreaterThan(10);
  expect(
    writing
      .filter(({ body }) => !/builderWrites\(|lockCourseCover\(/.test(body))
      .map(({ name }) => name)
  ).toEqual(NEED_NOT);
});

it('asks where it holds the cover for a write', () => {
  const held = methods.find(({ name }) => name === 'lockCourseCover');
  expect(held?.body).toContain('builderWrites(');
});
