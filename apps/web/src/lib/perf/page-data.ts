/**
 * A page's OWN data in a SvelteKit `__data.json` body (`front.pageDataKb`,
 * Codex-4mxee.12): its node, and the streamed chunks its promises point at.
 *
 * The body is one line holding every node of the route (each layout, then
 * the page, last), then one line per streamed chunk. A node encodes a
 * promise as `["Promise", i]`, where slot `i` of that node's array holds the
 * chunk's id; a chunk can hold promises of its own, the same way. So the
 * page's data is the LAST node, plus the chunks reachable from it. The
 * layouts' nodes and chunks are theirs, not the page's.
 *
 * Throws when the last node is not data (`skip`, or an error): a body asked
 * with `x-sveltekit-invalidated` that leaves the page out would otherwise
 * measure nothing and pass. That was the first gate's fault: it asked for
 * `x-sveltekit-invalidated=01`, which returns the org layout's node alone.
 */

interface DataNode {
  type: 'data';
  data: unknown[];
}

interface Chunk {
  type: 'chunk';
  id: number;
  data?: unknown[];
  error?: unknown;
}

const encoder = new TextEncoder();
const bytes = (text: string) => encoder.encode(text).byteLength;

/** The chunk ids an encoded array points at (`["Promise", i]` -> `data[i]`). */
function promisedIds(data: readonly unknown[] | undefined): number[] {
  if (!data) return [];
  const ids: number[] = [];
  for (const value of data) {
    if (
      Array.isArray(value) &&
      value.length === 2 &&
      value[0] === 'Promise' &&
      typeof value[1] === 'number'
    ) {
      const id = data[value[1]];
      if (typeof id === 'number') ids.push(id);
    }
  }
  return ids;
}

/** The page's own data in bytes: its node, as sent, and its chunks' lines. */
export function pageDataBytes(body: string): number {
  const [head, ...lines] = body.split('\n').filter((line) => line.trim());
  if (!head) throw new Error('page data: an empty body');
  const nodes = (JSON.parse(head) as { nodes?: unknown[] }).nodes ?? [];
  const page = nodes.at(-1) as Partial<DataNode> | null | undefined;
  if (!page || page.type !== 'data' || !Array.isArray(page.data)) {
    throw new Error(
      `page data: the page's node is ${page ? `"${String(page.type)}"` : 'missing'}, not data`
    );
  }
  const chunks = new Map<number, { line: string; chunk: Chunk }>();
  for (const line of lines) {
    const chunk = JSON.parse(line) as Chunk;
    if (chunk.type === 'chunk') chunks.set(chunk.id, { line, chunk });
  }
  let total = bytes(JSON.stringify(page));
  const seen = new Set<number>();
  const queue = promisedIds(page.data);
  while (queue.length) {
    const id = queue.shift() as number;
    if (seen.has(id)) continue;
    seen.add(id);
    const found = chunks.get(id);
    if (!found) continue;
    total += bytes(found.line);
    queue.push(...promisedIds(found.chunk.data));
  }
  return total;
}
