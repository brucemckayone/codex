/**
 * How Search comes out of its button, the screen it is, and that it opens at
 * an address of its own: for the frame inside (`../inside`) and a visitor's
 * (`../visit`). Nothing of the screen itself is here.
 */
import type { SearchMotion } from '$lib/components/search/search-motion';
import { ripple } from '../frame/ripple';
import { onSought } from './at';

const way: SearchMotion = { ...ripple, onSought };

export const searchMotion: SearchMotion = {
  ...way,
  screen: () => import('./screen').then((read) => read.drawnSearch()),
};

/**
 * For somebody who has not joined: the same screen, in their words. Most of
 * them never search, so none of it is read until they go for it.
 */
export const visitorSearchMotion: SearchMotion = {
  ...way,
  onlyWhenAsked: true,
  screen: () => import('./screen').then((read) => read.visitorSearch()),
};
