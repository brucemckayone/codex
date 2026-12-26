/**
 * The name's own letters, softened twice, so the light knows where their
 * edges are: near, for the wall inside a letter, and wide, for how the paper
 * swells round it. Ported as it was (`press` in `front/elements/page.js`).
 */
export interface PressPlan {
  /** How much of each point a letter covers, 0 to 1. */
  letters: Float32Array<ArrayBuffer>;
  w: number;
  h: number;
  /** The size the letters are set in, in pixels. */
  size: number;
}
/** Two numbers a point: near and wide. */
export interface Pressed {
  out: Float32Array<ArrayBuffer>;
  w: number;
  h: number;
}

export function press({ letters, w, h, size }: PressPlan): Pressed {
  const share = Math.min(1.3, Math.max(0.34, size / 250));
  const spread = (f: Float32Array, r: number) => {
    const o = new Float32Array(f.length);
    const p = new Float32Array(f.length);
    const n = 2 * r + 1;
    const at = (i: number, end: number) => Math.min(end - 1, Math.max(0, i));
    for (let j = 0; j < h; j++) {
      let u = 0;
      for (let i = -r; i <= r; i++) u += f[j * w + at(i, w)];
      for (let i = 0; i < w; i++) {
        o[j * w + i] = u / n;
        u += f[j * w + at(i + r + 1, w)] - f[j * w + at(i - r, w)];
      }
    }
    for (let i = 0; i < w; i++) {
      let u = 0;
      for (let j = -r; j <= r; j++) u += o[at(j, h) * w + i];
      for (let j = 0; j < h; j++) {
        p[j * w + i] = u / n;
        u += o[at(j + r + 1, h) * w + i] - o[at(j - r, h) * w + i];
      }
    }
    return p;
  };
  const near = Math.max(1, Math.round(4 * share));
  const far = Math.max(2, Math.round(8 * share));
  const close = spread(spread(letters, near), near);
  const wide = spread(spread(spread(letters, far), far), far);
  const out = new Float32Array(w * h * 2);
  for (let i = 0; i < letters.length; i++) {
    out[i * 2] = close[i];
    out[i * 2 + 1] = wide[i];
  }
  return { out, w, h };
}
