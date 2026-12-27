import { describe, expect, it } from 'vitest';
import {
  DEFINITIONS,
  type KitSection,
  SECTION_TYPE_IDS,
} from '$lib/page-builder/kit';
import type { SectionTypeId } from '$lib/page-builder/kit/model/ids';
import {
  type DrawnNote,
  drawnNotes,
  drawnNoteWords,
  type PrintedFields,
  unwrittenIds,
} from './drawn-notes';

const MARROW = 'of-blood-and-bones';
const TITLE = 'Bone Deep';

/** A page that prints some of every kind; the real list is the page's own. */
const PRINTED: PrintedFields = {
  hero: ['eyebrow', 'body'],
  problem: ['heading', 'body'],
  faq: ['items'],
  instructor: ['name', 'role', 'quote', 'body'],
  curriculum: [],
  pricing: ['offers'],
};

/** A section as the builder adds it, with what the creator changed. */
function section(
  type: SectionTypeId,
  changed: Record<string, unknown> = {},
  rest: Partial<KitSection> = {}
): KitSection {
  const starter = DEFINITIONS[type].starter({
    courseTitle: TITLE,
    courseLede: null,
  });
  return {
    id: type,
    type,
    enabled: true,
    props: { ...starter, ...changed },
    ...rest,
  } as KitSection;
}

const noteOf = (...sections: KitSection[]): DrawnNote | undefined =>
  drawnNotes(MARROW, sections, TITLE, PRINTED).get(
    sections[sections.length - 1].id
  );

describe('drawnNotes', () => {
  it('says a section still all starter words is not written yet', () => {
    expect(noteOf(section('problem'))).toEqual({
      kind: 'unwritten',
      boxes: null,
    });
    expect(noteOf(section('faq'))).toEqual({ kind: 'unwritten', boxes: null });
  });

  it('names the boxes left, once some of it is the creator’s', () => {
    const labels = DEFINITIONS.problem.fields;
    expect(noteOf(section('problem', { heading: 'You hold it all' }))).toEqual({
      kind: 'unwritten',
      boxes: [labels.find(({ key }) => key === 'body')?.label],
    });
  });

  it('names only boxes that page prints', () => {
    const note = noteOf(section('hero', { eyebrow: 'A slow return' }));
    expect(note).toEqual({
      kind: 'unwritten',
      boxes: [DEFINITIONS.hero.fields.find(({ key }) => key === 'body')?.label],
    });
  });

  it('says nothing of a section the creator has written', () => {
    expect(
      noteOf(
        section('problem', {
          heading: 'You hold it all',
          body: 'And it shows.',
        })
      )
    ).toBeUndefined();
  });

  it('says so of written words that page has no place for', () => {
    expect(noteOf(section('curriculum', { heading: 'Three tides' }))).toEqual({
      kind: 'no-place',
      of: 'words',
    });
    expect(noteOf(section('pricing', { heading: 'Come in' }))).toEqual({
      kind: 'no-place',
      of: 'words',
    });
  });

  it('says so of a written part that page has no place for', () => {
    expect(
      noteOf(section('benefits', { heading: 'What the grief gives' }))
    ).toEqual({ kind: 'no-place', of: 'part' });
  });

  it('says nothing of a part with no place that nobody has written', () => {
    expect(noteOf(section('benefits'))).toBeUndefined();
    expect(noteOf(section('curriculum'))).toBeUndefined();
  });

  it('gives each type one place: the first that is not hidden', () => {
    const second = section(
      'problem',
      { heading: 'Again', body: 'And again.' },
      { id: 'second' }
    );
    expect(noteOf(section('problem'), second)).toEqual({
      kind: 'no-place',
      of: 'part',
    });
    expect(
      noteOf(section('problem', {}, { enabled: false }), second)
    ).toBeUndefined();
  });

  it('says nothing of a hidden section', () => {
    expect(noteOf(section('problem', {}, { enabled: false }))).toBeUndefined();
  });

  it('says a guide with no name is left out, once there is something to leave', () => {
    const box = DEFINITIONS.instructor.fields.find(
      ({ key }) => key === 'name'
    )?.label;
    expect(noteOf(section('instructor', { role: 'Doula' }))).toEqual({
      kind: 'needs',
      box,
    });
    expect(
      noteOf(section('instructor', { role: 'Doula', name: '  ' }))
    ).toEqual({ kind: 'needs', box });
    expect(noteOf(section('instructor'))).toEqual({
      kind: 'unwritten',
      boxes: null,
    });
    expect(
      noteOf(section('instructor', { name: 'Luzura', body: 'I sit with it.' }))
    ).toBeUndefined();
  });

  it('passes over a type it does not know', () => {
    const odd = {
      ...section('problem'),
      type: 'gone',
    } as unknown as KitSection;
    expect(noteOf(odd)).toBeUndefined();
  });

  it('says nothing at all of an empty section, of any type', () => {
    for (const type of SECTION_TYPE_IDS) {
      const empty = { ...section(type), props: {} } as KitSection;
      expect(noteOf(empty), type).toBeUndefined();
    }
  });
});

describe('where it is said', () => {
  const page = [section('problem'), section('benefits', { heading: 'Mine' })];

  it('nowhere but in a space that may choose its look', () => {
    expect(drawnNotes(MARROW, page, TITLE, PRINTED).size).toBe(2);
    for (const slug of ['hollow-oak', '', null, undefined]) {
      expect(drawnNotes(slug, page, TITLE, PRINTED).size).toBe(0);
    }
  });

  it('marks in the list only a section that is starter words and no more', () => {
    const some = section('faq', {}, { id: 'some' });
    const notes = new Map<string, DrawnNote>([
      ...drawnNotes(MARROW, page, TITLE, PRINTED),
      [some.id, { kind: 'unwritten', boxes: ['Questions'] }],
    ]);
    expect([...unwrittenIds(notes)]).toEqual(['problem']);
  });
});

describe('drawnNoteWords', () => {
  it('names the boxes', () => {
    expect(
      drawnNoteWords({ kind: 'unwritten', boxes: ['Heading', 'Text'] }, true)
    ).toContain('Heading, Text');
  });

  it('speaks of today’s page only while the space is on it', () => {
    for (const of of ['part', 'words'] as const) {
      const note = { kind: 'no-place', of } as const;
      expect(drawnNoteWords(note, false)).toContain('Today’s page still');
      expect(drawnNoteWords(note, true)).not.toContain('Today’s page');
      expect(drawnNoteWords(note, true)).toContain('kept');
    }
  });
});
