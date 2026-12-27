import { vi } from 'vitest';

/*
  A canvas for the tests. jsdom has none, so whatever paints stops there before
  it has begun, and an error in it is seen by nobody. This one takes everything
  and shows nothing. It remembers how much was painted, whether a photograph
  was, and every number that was none.
*/
export interface Painted {
  strokes: number;
  photographs: number;
  /** What was given something that is no number, by the name of what was called. */
  faults: string[];
  /** What an empty place is on the graphics card: red, green, blue and how solid. */
  empty?: unknown[];
  /** What each of a shader's settings of four numbers was given, by its name. */
  fours: Map<string, number[][]>;
}
type Args = readonly unknown[];

const PHOTOGRAPH = { width: 800, height: 600, close() {} };
const INK =
  /^(fill|stroke|fillRect|fillText|drawImage|drawArrays|drawElements)$/;
const gradient = { addColorStop() {}, setTransform() {} };

/** Which of a shader's own numbers it was. */
const nameOf = (one: unknown): string =>
  one && typeof one === 'object' && 'name' in one ? String(one.name) : '';

function context(canvas: HTMLCanvasElement, seen: Painted, answers: object) {
  const note = (name: string, args: Args) => {
    const numbers = args.flatMap((one) =>
      Array.isArray(one) || ArrayBuffer.isView(one)
        ? Array.from(one as unknown as ArrayLike<unknown>)
        : [one]
    );
    if (
      numbers.some((one) =>
        typeof one === 'number' ? !Number.isFinite(one) : one === undefined
      )
    )
      seen.faults.push(
        `${name} ${nameOf(args[0])}(${numbers.filter((one) => typeof one !== 'object').slice(0, 6)})`
      );
    if (INK.test(name)) seen.strokes++;
    if (name === 'clearColor') seen.empty = [...args];
    if (name === 'uniform4f') {
      const own = nameOf(args[0]);
      const had = seen.fours.get(own) ?? [];
      had.push(args.slice(1) as number[]);
      seen.fours.set(own, had);
    }
    if (args.includes(PHOTOGRAPH)) seen.photographs++;
  };
  const own: Record<string, unknown> = { canvas, ...answers };
  return new Proxy(own, {
    get(_, key) {
      const name = String(key);
      const known = own[name];
      if (known !== undefined && typeof known !== 'function') return known;
      // What a graphics card calls its settings.
      if (/^[A-Z][A-Z0-9_]+$/.test(name)) return name.length + 1;
      return (...args: Args) => {
        note(name, args);
        return typeof known === 'function' ? known(...args) : {};
      };
    },
    set(_, key, value) {
      if (typeof value === 'number') note(String(key), [value]);
      own[String(key)] = value;
      return true;
    },
  });
}

const paper = {
  font: '',
  globalAlpha: 1,
  lineWidth: 1,
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  createPattern: () => gradient,
  measureText: (text: string) => ({ width: 8 * text.length }),
  getImageData: (_x: number, _y: number, w: number, h: number) => ({
    width: w,
    height: h,
    data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => i % 251),
  }),
  createImageData: (w: number, h: number) => ({
    width: w,
    height: h,
    data: new Uint8ClampedArray(w * h * 4),
  }),
};
const card = {
  isContextLost: () => false,
  getShaderParameter: () => true,
  getProgramParameter: () => true,
  getShaderInfoLog: () => '',
  getProgramInfoLog: () => '',
  getParameter: () => 8192,
  getError: () => 0,
  getAttribLocation: () => 0,
  getUniformLocation: (_: unknown, name: string) => ({ name }),
  getExtension: () => ({ loseContext() {} }),
};

/** From now on every canvas can be painted on; with `webgl` by the graphics card too. Photographs come when they are asked for. */
export function bringCanvas({ webgl }: { webgl: boolean }): Painted {
  const seen: Painted = {
    strokes: 0,
    photographs: 0,
    faults: [],
    fours: new Map(),
  };
  const given = new WeakMap<HTMLCanvasElement, { kind: string; is: unknown }>();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    function (this: HTMLCanvasElement, kind: string) {
      const had = given.get(this);
      if (had) return (had.kind === kind ? had.is : null) as null;
      if (kind !== '2d' && !webgl) return null;
      const is = context(this, seen, kind === '2d' ? paper : card);
      given.set(this, { kind, is });
      return is as unknown as null;
    } as HTMLCanvasElement['getContext']
  );
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    status: 200,
    blob: async () => null,
  }));
  vi.stubGlobal('createImageBitmap', async () => PHOTOGRAPH);
  vi.stubGlobal('Path2D', pathOf(seen));
  vi.stubGlobal('DOMMatrix', class {});
  return seen;
}

/** A path takes the same numbers as a canvas does, or a path as it is written in SVG. */
const pathOf = (seen: Painted) =>
  function Path2D(written?: unknown): object {
    if (typeof written === 'string' && /NaN|undefined|Infinity/.test(written))
      seen.faults.push(`Path2D ${written.slice(0, 40)}`);
    return context(document.createElement('canvas'), seen, {});
  };

interface View {
  picture?(src: string, come: () => void): void;
  destroy(): void;
}
/**
 * Gives the real paint what a page would have painted, once before its
 * photographs have come and once after. A page's own test walks it with a
 * stand-in for the paint, and hands over what that was given.
 */
export async function play<V extends View>(
  webgl: boolean,
  make: (canvas: HTMLCanvasElement) => V | null,
  photographs: Iterable<string>,
  draw: (view: V) => void
): Promise<Painted> {
  const seen = bringCanvas({ webgl });
  const view = make(document.createElement('canvas'));
  if (!view) throw new Error('It would not paint');
  draw(view);
  for (const src of photographs) view.picture?.(src, () => {});
  for (let i = 0; i < 20; i++) await Promise.resolve();
  draw(view);
  view.destroy();
  return seen;
}
