/**
 * The drawn look's stylesheets, in the order they apply. Each is its own
 * hashed file (`?url`, as the card styles' are), linked by the org layout
 * only for an org that has the look.
 */
const URLS = import.meta.glob<string>('./styles/*.css', {
  query: '?url',
  import: 'default',
  eager: true,
});

/** First the tokens, then the drawing kit, the frame, then the parts and the pages. */
const ORDER = [
  'tokens',
  'ink-art',
  'dock-art',
  'ink',
  'ground',
  'frame',
  'dock',
  'card',
  'rings',
  'band',
  'into',
  'parts',
  'foryou',
] as const;

export const SHEETS: readonly string[] = ORDER.map((name) => {
  const url = URLS[`./styles/${name}.css`];
  if (!url) throw new Error(`The drawn look has no stylesheet "${name}"`);
  return url;
});

/** The look's one typeface. */
export const FONTS =
  'https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400..700;1,400&display=swap';
