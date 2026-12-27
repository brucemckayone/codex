/**
 * What can be chosen in Search, as the look's filter takes it: plain groups
 * of links (`../filter/filter.svelte.ts`). The counts and which of them are
 * offered at all are the app's own (`filterGroups`). Pure.
 */
import {
  lenName,
  NO_SCOPE,
  type ScopeFacet,
  type ScopeNames,
  type SearchFilterGroups,
  type SearchKind,
  type SearchScope,
  scopeChips,
  scopeOn,
  toggleScope,
} from '$lib/search/screen';
import * as m from '$paraglide/messages';
import { wayWords } from '../explore/groups';
import type { Choice, ChoiceGroup, Taken } from '../filter/filter.svelte';
import { addressOf } from './address';

const KIND: Record<SearchKind, () => string> = {
  video: m.drawn_filter_films,
  audio: m.drawn_filter_recordings,
  written: m.drawn_filter_reads,
  portal: m.drawn_filter_portals,
};
/** A kind, for many of it: "Films". */
export const kindWords = (kind: SearchKind): string => KIND[kind]();

/** More topics than this: the fullest first, with a way to all of them. */
const MOST_TOPICS = 8;

export function choiceGroups(
  groups: SearchFilterGroups,
  words: string,
  scope: SearchScope,
  names: ScopeNames,
  visitor = false
): ChoiceGroup[] {
  const to = (next: SearchScope) => addressOf(words, next);
  const of = (
    key: string,
    title: string,
    choices: Choice[],
    more: Partial<ChoiceGroup> = {}
  ): ChoiceGroup[] =>
    // A group with nothing left in any of it says nothing.
    choices.some(({ on, count }) => on || count !== 0)
      ? [{ key, title, choices, ...more }]
      : [];

  return [
    ...(groups.kind.length > 1 || scope.kind
      ? of(
          'kind',
          m.drawn_filter_kind(),
          groups.kind.map(({ value, count, pressed }) => ({
            key: value,
            label: kindWords(value),
            href: to(toggleScope(scope, 'kind', value)),
            on: pressed,
            count,
          }))
        )
      : []),
    ...(groups.lib
      ? of('yours', m.search_filter_yours(), [
          {
            key: 'yours',
            label: m.search_chip_library(),
            href: to(toggleScope(scope, 'lib', true)),
            on: scope.lib,
            count: groups.lib.count,
          },
        ])
      : []),
    ...of(
      'topic',
      m.drawn_filter_topic(),
      groups.topic.map(({ value, count, pressed }) => ({
        key: value,
        label: names.topic(value) ?? value,
        href: to(toggleScope(scope, 'topic', value)),
        on: pressed,
        count,
      })),
      { stacked: true, most: MOST_TOPICS }
    ),
    ...of(
      'who',
      m.drawn_explore_who(),
      groups.who.map(({ value, count, pressed }) => ({
        key: value,
        label: wayWords(value, visitor),
        href: to(toggleScope(scope, 'who', value)),
        on: pressed,
        count,
      }))
    ),
    ...of(
      'len',
      m.kind_len(),
      groups.len.map(({ value, count, pressed }) => ({
        key: value,
        label: lenName(value, scope.kind),
        href: to(toggleScope(scope, 'len', value)),
        on: pressed,
        count,
      }))
    ),
    ...(groups.maker.length > 1 || scope.maker
      ? of(
          'maker',
          m.search_filter_maker(),
          groups.maker.map(({ value, count, pressed }) => ({
            key: value.id,
            label: value.name,
            href: to(toggleScope(scope, 'maker', value.id)),
            on: pressed,
            count,
          }))
        )
      : []),
  ];
}

/** Where it looks, as words to press off. */
export function takenOf(
  words: string,
  scope: SearchScope,
  names: ScopeNames,
  visitor = false
): Taken[] {
  // The look's own words where it has them.
  const said = (facet: ScopeFacet) =>
    facet === 'kind' && scope.kind
      ? kindWords(scope.kind)
      : facet === 'who' && scope.who
        ? wayWords(scope.who, visitor)
        : null;
  return scopeChips(scope, names).map(({ facet, label }) => ({
    key: facet,
    label: said(facet) ?? label,
    href: addressOf(words, { ...scope, [facet]: NO_SCOPE[facet] }),
  }));
}

/** The same words with nothing chosen; null when nothing is. */
export const clearOf = (words: string, scope: SearchScope): string | null =>
  scopeOn(scope) ? addressOf(words, NO_SCOPE) : null;
