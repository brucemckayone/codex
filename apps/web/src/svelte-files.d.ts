/**
 * For `tsc` alone (`pnpm typecheck`, as CI runs it): it reads no .svelte file
 * and takes each for a component and nothing else. A drawn page's file also
 * hands over its stylesheet (`$lib/look/pages`), from its `<script module>`.
 * svelte-check reads the files themselves, and never comes here.
 */
declare module '*.svelte' {
  export const sheet: string;
}
