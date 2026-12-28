/**
 * `@codex/validation/pure`: the helpers, limits and constants that load no
 * zod (Codex-4mxee.10.17). Browser code imports from here; only a file that
 * really parses takes the barrel (`@codex/validation`), which re-exports all
 * of this. Nothing under `pure/` may import zod or a schema module at run
 * time (`__tests__/pure-entry.test.ts`; `check:weight-boundaries` holds the
 * app to this entry).
 */
export * from '../text';
export * from './brand-tokens';
export * from './colour';
export * from './cover-engraving';
export * from './front';
export * from './ids';
export * from './image';
export * from './limits';
export * from './portal-needs';
export * from './portal-page';
export * from './portal-pages';
export * from './search';
export * from './settings';
export * from './topic';
