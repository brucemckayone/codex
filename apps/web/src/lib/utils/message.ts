/**
 * A message function held as a value: one of the `m.key` functions from
 * `$paraglide/messages`, kept in a map or passed to a helper (Codex-4mxee.10.16).
 *
 * Paraglide 3 types each message with exactly the values it fills in: a message
 * that reads `{style}` requires `{ style }`. So a function type held for many
 * messages names the values its CALLER passes (`Message<{ style: string }>`), and
 * every message that reads some or none of them fits. With no values
 * (`Message`), the call takes no argument.
 *
 * It returns `string`: Paraglide's `LocalizedString` is a string, and whoever
 * holds a message only reads its text.
 */
export type Message<Inputs extends object = Record<string, never>> = Record<
  string,
  never
> extends Inputs
  ? (inputs?: Inputs) => string
  : (inputs: Inputs) => string;
