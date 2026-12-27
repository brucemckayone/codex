/**
 * The look's shared styles, as one file: every page inside needs all of it,
 * so it is one request and not thirteen. The org layout links it only for an
 * org with the look. A page's own styles come with the page (`../pages.ts`).
 */
import look from './styles/look.css?url';

export const SHEETS: readonly string[] = [look];
export { FONTS } from './fonts';
