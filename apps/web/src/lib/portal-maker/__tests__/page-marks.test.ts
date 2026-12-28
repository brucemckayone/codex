// @vitest-environment node

/**
 * From a portal as it is written, through the page a visitor gets, and back:
 * each mark on the real pages leads to the words it stands on. Somebody adds a
 * question, leaves it empty and presses the next one: it is that one they write
 * in. The pages are drawn by the server here, with nothing standing in for them.
 */
import type { PortalDoc } from '@codex/shared-types';
import { PORTAL_PAGES } from '@codex/validation/pure';
import { JSDOM } from 'jsdom';
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import type { DrawnPageProps } from '$lib/components/portal-page/drawn/props';
import { salesPageOf } from '$lib/portals/sales/chapters';
import { blankPortal } from '../blank';
import { wordsOn, wordUnder, writeWord } from '../page-writing';
import { freshStage } from '../path';
import { salesInputOf, TODAY } from '../visitor';

vi.mock('$app/environment', () => ({ browser: false, dev: true }));
vi.mock('$app/navigation', () => ({ afterNavigate: () => {}, goto: () => {} }));
vi.mock('$lib/components/ui/IntroVideoModal/IntroVideoModal.svelte', () => ({
  default: () => {},
}));

const { serverPage } = await import(
  '$lib/components/portal-page/drawn/__fixtures__/server-page'
);
const { default: Today } = await import(
  '$lib/components/portal-page/PortalSalesPage.svelte'
);
const PAGES: Record<string, Component<DrawnPageProps> | null> = {
  through: (
    await import('$lib/components/portal-page/drawn/through/Through.svelte')
  ).default,
  gathering: (
    await import('$lib/components/portal-page/drawn/gathering/Gathering.svelte')
  ).default,
  light: (await import('$lib/components/portal-page/drawn/light/Light.svelte'))
    .default,
  touch: (await import('$lib/components/portal-page/drawn/touch/Touch.svelte'))
    .default,
  around: (
    await import('$lib/components/portal-page/drawn/around/Around.svelte')
  ).default,
  between: (
    await import('$lib/components/portal-page/drawn/between/Between.svelte')
  ).default,
  [TODAY]: null,
};

const OURS = 'A sentence of ours that nobody replaced.';
/** In each list: an empty one first, ours, one that is written, an empty one, another. */
function writing(): PortalDoc {
  const doc = blankPortal('Quiet water');
  doc.ours = [OURS];
  doc.line = 'Ten nights by the river.';
  doc.forYou = 'You have not slept well.\nNot for months.';
  doc.needs = 'A candle, and a door that shuts.';
  doc.guide = {
    name: 'Luz',
    role: 'Night nurse',
    words: 'Come as you are.',
    picture: null,
  };
  doc.after = ['', OURS, 'You sleep.', '', 'You wake slowly.'];
  doc.voices = [
    { text: '', by: '' },
    { text: OURS, by: OURS },
    { text: 'It changed my nights.', by: 'Ana' },
    { text: '', by: '' },
    { text: 'I am still here.', by: 'Bo' },
  ];
  doc.faq = [
    { question: '', answer: '' },
    { question: OURS, answer: OURS },
    { question: 'How long is it?', answer: 'Ten evenings.' },
    { question: '', answer: '' },
    { question: 'Is it alone?', answer: 'With eleven others.' },
  ];
  doc.stages = ['Arrive', 'Stay'].map((name) => ({
    ...freshStage(name),
    gloss: `${name}, in a few words`,
    about: `${name}, at more length.`,
  }));
  return doc;
}

const AROUND = {
  id: 'p',
  orgId: 'o',
  orgName: 'MARROW',
  pictures: {},
  pieces: {},
  memberships: [],
};
function pageOf(doc: PortalDoc, page: string): Document {
  const input = salesInputOf(doc, AROUND, { page });
  const Page = PAGES[page];
  if (Page) return serverPage(Page, input).document;
  const { chapters, lead } = salesPageOf(input);
  const { body } = render(Today, {
    props: {
      chapters,
      lead,
      world: 'water',
      cover: null,
      title: input.course.title,
      sellPreview: Promise.resolve(null),
      checkout: () => '/',
      builder: null,
      backHref: '/',
    },
  });
  return new JSDOM(body).window.document;
}
const letters = (text: string) => text.replace(/\s+/g, '');
/** What the page says under each mark, in one piece. */
function said(root: Document): Record<string, string> {
  const by: Record<string, string> = {};
  for (const el of root.querySelectorAll<HTMLElement>('[data-word]')) {
    const key = el.dataset.word ?? '';
    by[key] = (by[key] ?? '') + letters(el.textContent ?? '');
  }
  return by;
}

it('asks this of every page there is, and of the one that is not offered yet', () => {
  expect(Object.keys(PAGES).sort()).toEqual(
    [...PORTAL_PAGES.map(({ id }) => id), 'between'].sort()
  );
});

describe.each(Object.keys(PAGES))('%s', (page) => {
  const doc = writing();
  const shown = said(pageOf(doc, page));
  const words = wordsOn(doc);

  it('marks each text with the place it was written in, to the letter', () => {
    expect(Object.keys(shown).length).toBeGreaterThan(8);
    for (const [key, text] of Object.entries(shown))
      expect([key, text]).toEqual([key, letters(words[key]?.text ?? '')]);
  });

  it('has the later ones of a list, with the empty and ours before them counted', () => {
    expect(shown).toMatchObject({
      'faq.2.question': letters('How long is it?'),
      'faq.4.answer': letters('With eleven others.'),
      'voices.2.by': 'Ana',
      'voices.4.by': 'Bo',
    });
    // Today's page says these in marks of its own, so nobody writes in them there.
    if (page === TODAY) return;
    expect(shown).toMatchObject({
      'after.2': letters('You sleep.'),
      'after.4': letters('You wake slowly.'),
      'voices.4.text': letters('I am still here.'),
      needs: letters(doc.needs),
    });
  });

  it.each(
    Object.keys(shown)
  )('a press on %s writes there, and changes nothing else that is said', (key) => {
    const on = pageOf(doc, page).querySelector(`[data-word="${key}"]`);
    const next = writing();
    const pressed = wordUnder(on as Element, words);
    writeWord(next, pressed ?? '', 'Said anew');
    expect(said(pageOf(next, page))).toEqual({
      ...shown,
      [key]: letters('Said anew'),
    });
  });
});
