/**
 * A shape as a field the shader can stand in. For each point: how far it is
 * from the shape's edge (r, below 0 inside), WHEN a liquid poured in at its
 * eye would reach it (g, 0 to about 1), and how wide the stroke is there (b).
 * Works for any shape. Ported as it was (`front/kit/field-worker.js`).
 */
export interface Field {
  /** Four numbers a point, from the lowest row up. */
  out: Float32Array<ArrayBuffer>;
  n: number;
  /** Where the liquid is poured in, as a share. */
  eye: [number, number];
}

export function fieldOf({ mask, n }: { mask: Uint8Array; n: number }): Field {
  const N = n * n,
    inf = 1e9;
  const edt = (f) => {
    // Felzenszwalb and Huttenlocher, both passes
    const d = new Float32Array(N),
      v = new Int32Array(n),
      z = new Float32Array(n + 1),
      g = new Float32Array(n);
    const line = (get, put) => {
      for (let q = 0; q < n; q++) g[q] = get(q);
      let k = 0;
      v[0] = 0;
      z[0] = -inf;
      z[1] = inf;
      for (let q = 1; q < n; q++) {
        let s: number;
        do {
          const p = v[k];
          s = (g[q] + q * q - g[p] - p * p) / (2 * q - 2 * p);
        } while (s <= z[k] && --k > -1);
        k++;
        v[k] = q;
        z[k] = s;
        z[k + 1] = inf;
      }
      k = 0;
      for (let q = 0; q < n; q++) {
        while (z[k + 1] < q) k++;
        put(q, (q - v[k]) ** 2 + g[v[k]]);
      }
    };
    for (let x = 0; x < n; x++)
      line(
        (q) => f[q * n + x],
        (q, val) => {
          d[q * n + x] = val;
        }
      );
    for (let y = 0; y < n; y++)
      line(
        (q) => d[y * n + q],
        (q, val) => {
          d[y * n + q] = val;
        }
      );
    return d;
  };
  const inside = new Uint8Array(N),
    a = new Float32Array(N),
    b = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    inside[i] = mask[i] > 110 ? 1 : 0;
    a[i] = inside[i] ? inf : 0;
    b[i] = inside[i] ? 0 : inf;
  }
  const di = edt(a),
    dout = edt(b),
    sd = new Float32Array(N);
  for (let i = 0; i < N; i++)
    sd[i] = inside[i] ? -(Math.sqrt(di[i]) - 0.5) : Math.sqrt(dout[i]) - 0.5;
  // The eye: the thickest place near the middle.
  let eye = 0,
    best = -1;
  for (let i = 0; i < N; i++)
    if (inside[i]) {
      const x = (i % n) / n - 0.5,
        y = ((i / n) | 0) / n - 0.5;
      const s = Math.min(-sd[i], n * 0.03) * Math.exp(-(x * x + y * y) * 60);
      if (s > best) {
        best = s;
        eye = i;
      }
    }
  // Arrival: the cheapest road from the eye, dear to leave the mark. Buckets, since the costs are small whole numbers.
  const cost = new Float32Array(N).fill(inf),
    OUT = 46,
    B = 4 * OUT * 16,
    buckets = Array.from({ length: B }, () => []);
  cost[eye] = 0;
  buckets[0].push(eye);
  let left = 1,
    c = 0;
  const step = [
    [-1, 0, 5],
    [1, 0, 5],
    [0, -1, 5],
    [0, 1, 5],
    [-1, -1, 7],
    [1, -1, 7],
    [-1, 1, 7],
    [1, 1, 7],
  ];
  while (left > 0) {
    const q = buckets[c % B];
    while (q.length) {
      const i = q.pop();
      left--;
      if (cost[i] < c) continue;
      const x = i % n,
        y = (i / n) | 0;
      for (const [dx, dy, w] of step) {
        const X = x + dx,
          Y = y + dy;
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        const j = Y * n + X,
          nc = c + (inside[j] ? w : Math.round((w * OUT) / 5));
        if (nc < cost[j]) {
          cost[j] = nc;
          buckets[Math.round(nc) % B].push(j);
          left++;
        }
      }
    }
    c++;
  }
  const seen = [];
  for (let i = 0; i < N; i += 7) if (inside[i]) seen.push(cost[i]);
  seen.sort((p, q) => p - q);
  const far = seen[Math.floor(seen.length * 0.985)] || 1;
  // The stroke's half width: the deepest point nearby, spread along the stroke.
  let wd = new Float32Array(N);
  for (let i = 0; i < N; i++) wd[i] = Math.max(0, -sd[i]);
  const R = Math.max(3, Math.round(n / 48));
  for (let pass = 0; pass < 2; pass++)
    for (const [ax, st] of [
      [0, 1],
      [1, n],
    ]) {
      const o = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const p = ax ? (i / n) | 0 : i % n;
        let m = 0;
        for (let k = -R; k <= R; k++) {
          const q = p + k;
          if (q >= 0 && q < n) m = Math.max(m, wd[i + k * st]);
        }
        o[i] = m;
      }
      wd = o;
    }
  const blur = (s, r) => {
    for (const [ax, st] of [
      [0, 1],
      [1, n],
    ]) {
      const o = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const p = ax ? (i / n) | 0 : i % n;
        let m = 0,
          w = 0;
        for (let k = -r; k <= r; k++) {
          const q = p + k;
          if (q >= 0 && q < n) {
            m += s[i + k * st];
            w++;
          }
        }
        o[i] = m / w;
      }
      s = o;
    }
    return s;
  };
  const S = blur(sd, 1),
    T = blur(
      cost.map((v) => Math.min(v / far, 1.6)),
      1
    ),
    W = blur(wd, R);
  const out = new Float32Array(N * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x,
        o = ((n - 1 - y) * n + x) * 4;
      out[o] = S[i] / n;
      out[o + 1] = T[i];
      out[o + 2] = Math.max(W[i], 1.5) / n;
      out[o + 3] = 1;
    }
  return {
    out,
    n,
    eye: [((eye % n) + 0.5) / n, 1 - (((eye / n) | 0) + 0.5) / n],
  };
}

/** The same, from the highest row down: how the shader reads a word. */
export function fromTheTop({ out, n, eye }: Field): Field {
  const turned = new Float32Array(out.length);
  const row = n * 4;
  for (let v = 0; v < n; v++)
    turned.set(out.subarray((n - 1 - v) * row, (n - v) * row), v * row);
  return { out: turned, n, eye };
}
