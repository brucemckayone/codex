<!--
  @component WordRows

  A list of words, a line or two boxes a row: carried by its grip, by the arrow
  keys on it, taken out, added to. The rows are `SortableRows`, as everywhere in
  the studio; this puts a portal's boxes in them.

  @prop rows     What is in them now
  @prop fields   The boxes of a row
  @prop most     As many as there may be
  @prop nameFor  What a row is called where it is spoken of
  @prop add      The words on the button for one more
  @prop isOurs   A text is one of our own starter sentences
  @prop onwrite  All of them, after each letter; `typing` names the box
-->
<script lang="ts" generics="T extends Record<string, string>">
  import { flushSync } from 'svelte';
  import SortableRows from '$lib/components/page-builder/editor/SortableRows.svelte';
  import WordBox from '../WordBox.svelte';

  interface Field {
    key: Extract<keyof T, string>;
    label: string;
    ask?: string;
    limit: number;
    lines?: boolean;
  }
  interface Props {
    rows: readonly T[];
    fields: readonly Field[];
    most: number;
    nameFor: (n: number) => string;
    add: string;
    isOurs?: (words: string) => boolean;
    onwrite: (rows: T[], typing?: string) => void;
  }
  const { rows, fields, most, nameFor, add, isOurs, onwrite }: Props = $props();

  let root: HTMLElement | undefined = $state();
  const boxes = () => [...(root?.querySelectorAll('textarea') ?? [])];
  const blank = $derived(Object.fromEntries(fields.map(({ key }) => [key, ''])) as T);
  /** One box a row: Enter goes on to the next, and past the last begins one. */
  const single = $derived(fields.length === 1);

  function write(i: number, key: Field['key'], words: string, typing?: string): void {
    onwrite(
      rows.map((row, at) => (at === i ? { ...row, [key]: words } : { ...row })),
      typing
    );
  }
  /** Inside the press: a phone opens its keyboard for nothing later, and the first letters go into the new row. */
  function more(): void {
    if (rows.length >= most) return;
    onwrite([...rows.map((row) => ({ ...row })), { ...blank }]);
    flushSync();
    boxes()[(rows.length - 1) * fields.length]?.focus();
  }
  function enter(i: number): void {
    const next = boxes()[i + 1];
    if (next) next.focus();
    else if (rows[i][fields[0].key].trim()) more();
  }
  function move(from: number, to: number): void {
    const next = rows.map((row) => ({ ...row }));
    next.splice(to, 0, ...next.splice(from, 1));
    onwrite(next);
  }
</script>

<div class="lines" bind:this={root}>
  <SortableRows
    count={rows.length}
    max={most}
    labelFor={(i) => nameFor(i + 1)}
    addLabel={add}
    onMove={move}
    onRemove={(i) => onwrite(rows.filter((_, at) => at !== i).map((row) => ({ ...row })))}
    onAdd={() => more()}
  >
    {#snippet row(i)}
      <div class="row">
        {#each fields as { key, label, ask, limit, lines } (key)}
          <WordBox
            {label}
            {ask}
            {limit}
            {lines}
            quiet={single}
            value={rows[i]?.[key] ?? ''}
            ours={isOurs?.(rows[i]?.[key] ?? '')}
            onwrite={(words) => write(i, key, words, `${i}.${key}`)}
            onclear={() => write(i, key, '')}
            onenter={single ? () => enter(i) : undefined}
          />
        {/each}
      </div>
    {/snippet}
  </SortableRows>
</div>

<style>
  .lines :global(.rows__add) {
    min-block-size: var(--space-11);
  }

  .row {
    display: grid;
    gap: var(--space-3);
    min-width: 0;
  }
</style>
