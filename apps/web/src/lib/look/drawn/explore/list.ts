/**
 * A list as it stands on the page: in what order, and under what headings.
 * What is open to them comes before what is not, except in an order somebody
 * asked for by name. The five quiet pictures come last in each stretch
 * (`../quiet`). Pure.
 */
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import * as m from '$paraglide/messages';
import { isQuiet, quietLast } from '../quiet';
import { capital } from '../say';
import { inOrderOf, type Order, waysOf } from './choose';
import type { IsOpen } from './order';

export interface Listed {
  /** In order. */
  pieces: Piece[];
  /** The heading each stands under; most have none. */
  heading: ReadonlyMap<string, string>;
  /** None of them says how long it is: said once, over them all. */
  allUnknown: boolean;
}

/** "With membership, or to keep": how the ones that are not open are had. */
function shutWords(shut: readonly Piece[], access: ForYouAccess): string {
  const ways = new Set(shut.flatMap((piece) => waysOf(piece, access)));
  return capital(
    [
      ways.has('member') && m.drawn_how_member(),
      ways.has('buy') && m.drawn_explore_keep().toLocaleLowerCase('en-GB'),
    ]
      .filter(Boolean)
      .join(', or ')
  );
}

/** The order is kept, but none of the five ever begins it while there is another. */
export function quietNotFirst(pieces: readonly Piece[]): Piece[] {
  const at = pieces.findIndex((piece) => !isQuiet(piece));
  return at > 0
    ? [pieces[at] as Piece, ...pieces.slice(0, at), ...pieces.slice(at + 1)]
    : [...pieces];
}

export function listed(
  found: readonly Piece[],
  ord: Order,
  isOpen: IsOpen,
  access: ForYouRead<ForYouAccess>
): Listed {
  const heading = new Map<string, string>();
  const under = (words: string, pieces: readonly Piece[]) => {
    for (const { id } of pieces) heading.set(id, words);
  };
  const openFirst = (pieces: readonly Piece[]) => [
    ...quietLast(pieces.filter(isOpen)),
    ...quietLast(pieces.filter((piece) => !isOpen(piece))),
  ];

  if (ord === 'az') {
    return {
      pieces: quietNotFirst(inOrderOf(found, ord)),
      heading,
      allUnknown: false,
    };
  }
  if (ord === 'short') {
    const known = found.filter((piece) => piece.durationSeconds !== null);
    const unknown = openFirst(
      inOrderOf(
        found.filter((piece) => piece.durationSeconds === null),
        'new'
      )
    );
    if (known.length > 0) under(m.drawn_explore_no_length(), unknown);
    return {
      pieces: [...quietNotFirst(inOrderOf(known, ord)), ...unknown],
      heading,
      allUnknown: found.length > 0 && known.length === 0,
    };
  }
  const pieces = openFirst(inOrderOf(found, ord));
  // What they hold not read: nobody is told that a piece is shut.
  if (access.ok) {
    const shut = pieces.filter((piece) => !isOpen(piece));
    under(shutWords(shut, access.value), shut);
  }
  return { pieces, heading, allUnknown: false };
}
