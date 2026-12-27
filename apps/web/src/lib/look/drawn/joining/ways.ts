/** The way from one of these pages to another, with the page they came from. */
export const to = (path: string, back: string | null | undefined): string =>
  back ? `${path}?redirect=${encodeURIComponent(back)}` : path;

/** Where somebody goes who came from nowhere in particular: For you. */
export const HOME = '/';
