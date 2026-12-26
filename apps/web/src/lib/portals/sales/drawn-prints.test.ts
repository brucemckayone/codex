/**
 * The list of what the drawn pages print, held to what they are made from: a
 * word is written into one field at a time, in every section there is, and
 * looked for in the document.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFINITIONS,
  type KitSection,
  type SectionTypeId,
} from '$lib/page-builder/kit';
import type { BlockField } from '$lib/page-builder/kit/model/types';
import { deriveOfferPaths } from '$lib/page-builder/offer-paths';
import { PORTALS } from './__fixtures__/portals';
import { portalDocumentOf } from './document';
import { DRAWN_PRINTS } from './drawn-prints';

const WORD = 'Zinnober';
const portal = PORTALS.two;
const [way] = deriveOfferPaths(portal.offer, portal.course);

/** This word, in the shape the field keeps. Null: the field holds no words. */
function filled(field: BlockField): unknown {
  switch (field.control) {
    case 'text':
    case 'textarea':
      return WORD;
    case 'list':
      return [WORD];
    case 'offer':
      return way?.id;
    case 'items':
      return [
        Object.fromEntries(
          (field.itemFields ?? []).flatMap((own) => {
            const value = filled(own);
            return value === null ? [] : [[own.key, value]];
          })
        ),
      ];
    default:
      return null;
  }
}
/** A guide without a name is no guide, so the name is always there. */
const NEEDED: Partial<Record<SectionTypeId, Record<string, unknown>>> = {
  instructor: { name: 'Nell' },
};

const TYPES = Object.values(DEFINITIONS);

it('knows every section there is', () => {
  expect(TYPES.length).toBeGreaterThan(10);
  expect(way).toBeDefined();
});

describe.each(TYPES.map((one) => [one.type, one] as const))('of %s', (type, {
  fields,
}) => {
  it('the document holds what the list says, and nothing else', () => {
    const printed = fields.flatMap((field) => {
      const value = filled(field);
      if (value === null) return [];
      const section: KitSection = {
        id: type,
        type,
        enabled: true,
        props: { ...NEEDED[type], [field.key]: value },
      };
      const doc = portalDocumentOf({ ...portal, sections: [section] });
      return JSON.stringify(doc).includes(WORD) ? [field.key] : [];
    });
    expect(printed.sort()).toEqual([...(DRAWN_PRINTS[type] ?? [])].sort());
  });
});
