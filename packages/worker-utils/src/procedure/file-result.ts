/**
 * An answer that is a file and not JSON, for `procedure()`: the policy, the
 * limit, the input check, the services and the error envelope are the same as
 * for any route, and the body goes out as it is.
 *
 * `keep` is how long anybody may keep the file. A year is for an address whose
 * bytes never change (a new file is a new address); an hour for one that can
 * be written again. It is said by the answer and not by the policy, because it
 * is known only once the file is; an error therefore never carries it.
 *
 * @example
 * ```typescript
 * handler: async (ctx) =>
 *   new FileResult(bytes, { contentType: 'image/jpeg', keep: 'year' }),
 * ```
 */
export class FileResult {
  constructor(
    public readonly body: ArrayBuffer,
    public readonly options: { contentType: string; keep: 'year' | 'hour' }
  ) {}
}
