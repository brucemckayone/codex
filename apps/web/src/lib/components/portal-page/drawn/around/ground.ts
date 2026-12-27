/**
 * Paints the ground with WebGL: the same light as `light.ts`, for every point
 * of the screen at once. Change one, change both.
 *
 * An edge of a layer is one row of a small table, how far out it is in each of
 * N directions; the shader reads it there. Only an edge is looked at more than
 * once for a point, so the rest of the screen costs what one look costs.
 */
import { fileFor, withBitmap } from '../bitmap';
import { coded } from '../colour';
import { programOf, readyOf } from '../gl';
import { type AroundColours, STEPS as SHADES } from './colours';
import { N } from './light';
import { LAYERS, STEPS } from './scenes';
import { type AroundView, lie } from './view';

/** The layers, a photograph and the last piece. The row after them is where the last piece ends. */
const MOST = LAYERS + 2;

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 size, c, mid0; uniform float px, has; uniform int n; uniform vec4 A[${MOST}], B[${MOST}], S[${STEPS}];   // A: how high, how much light it gives back, how far it swells, how near on the whole. B: what it is, how much clay, its own number, 1 when it ends again. S: where a step is, how high, how much light, its own number
uniform vec4 sun; uniform vec2 sky, pic, uneven; uniform vec3 view, last; uniform float real;
uniform sampler2D ramp, image, edges; out vec4 o; const float P2 = 6.28318530718; float edge;
float hash(vec2 p){ p = fract(p*vec2(.1031,.1130)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float grain(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float worn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y)-.5; }
float smoo(float a, float b, float v){ float t = clamp((v-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
float course(float x, float s){ return 7.*sin(x*.0043+s*1.7)+3.4*sin(x*.0102+s*4.1)+.8*sin(x*.029+s*7.3); }
float turn(vec2 q){ return fract(atan(q.y,q.x)/P2+1.)*${N}.; }
vec2 far(int row, float a){ int i = int(floor(a))%${N}, j = (i+1)%${N}; float r = texelFetch(edges,ivec2(i,row),0).r, s = texelFetch(edges,ivec2(j,row),0).r; return vec2(mix(r,s,fract(a)),(s-r)*${N}./P2); }
float weight(vec2 p, float i){ return 1.+.24*sin(p.x*.0051+p.y*.0023+i*1.9)+.18*sin(p.y*.0087-p.x*.0031+i*3.1); }
struct lit { float E, warm, kind; vec3 pic; };
lit light(vec2 p){
  vec2 q = p-c; float l = max(length(q),.001), a = turn(q), z = 0., k = 1., over = 0.; int own = -1, ground = 0; vec3 at[${MOST}]; bool on[${MOST}];
  for (int i=0;i<${STEPS};i++) if (p.y > S[i].x+(i>0?course(p.x,S[i].w):0.)) { z = S[i].y; k = S[i].z; ground = i; }
  for (int i=0;i<n;i++) { vec2 e = far(i,a); float lean = 1./length(vec2(1.,e.y/max(e.x,1.))), g = (l-e.x)*lean; at[i] = vec3(g,e); on[i] = l > e.x && (B[i].w < .5 || l < far(${MOST},a).x); }
  for (int i=0;i<n;i++) if (on[i] && A[i].x > z) { z = A[i].x; k = A[i].y; own = i; over = at[i].x; }
  float seen = 1., open = 1.;
  for (int i=0;i<n;i++) { float up = A[i].x-z; if (up > -.01) { edge = min(edge,abs(at[i].x)); if (B[i].w > .5) edge = min(edge,abs(l-far(${MOST},a).x)); } if (up <= .01) continue; up *= weight(p,B[i].z);
    float L = up/sun.z; vec2 s = q+sun.xy*L; float d = length(s), b = turn(s); vec2 e = far(i,b); float lean = 1./length(vec2(1.,e.y/max(e.x,1.))), soft = sun.w*L+1.5, cover = smoo(-.5,.5,(d-e.x)*lean/soft); if (B[i].w > .5) cover = max(0.,cover-smoo(-.5,.5,(d-far(${MOST},b).x)*lean/soft));
    seen = min(seen,1.-cover);
    if (!on[i] && B[i].w < .5) { float gap = mix(abs(A[i].w),max(0.,-at[i].x),smoo(0.,.7,l/at[i].y)); open *= 1.-.5*(1.-gap/length(vec2(gap,up*1.5))); } }
  float lam = 1., lip = 0.;
  if (own < 0 && ground > 0) { float g = p.y-S[ground].x-course(p.x,S[ground].w), up = (S[ground-1].y-z)*(1.+.55*sin(p.x*.0062+float(ground)*2.7)+.25*sin(p.x*.017+float(ground))), L = up*.62; if (up > .05) { edge = min(edge,abs(g)); seen = min(seen,mix(1.,.25+.75*smoo(-.6,1.4,(g-L*.5)/(L+1.5)),clamp(up/1.5,0.,1.))); } open *= 1.-.5*(1.-g/max(length(vec2(g,up*1.5)),.001)); }
  if (own >= 0) { float t = atan(q.y,q.x), w = A[own].z*(1.+.5*sin(t*2.+B[own].z*2.1)+.3*sin(t*5.+B[own].z)), slope = (B[own].x > 1.5 ? .4 : .7)*exp(-over/w), lean = 1./length(vec2(1.,at[own].z/max(at[own].y,1.))); vec2 u = q/l, v = vec2(u.x+u.y*at[own].z/l,u.y-u.x*at[own].z/l)*lean;
    lam = max(0.,(1.-slope*dot(v,sun.xy)/max(sun.z,.6))/length(vec2(1.,slope))); lip = exp(-over/3.2); }
  else if (ground < ${STEPS - 1} && S[ground].y-S[ground+1].y > .1) { float g = S[ground+1].x+course(p.x,S[ground+1].w)-p.y; edge = min(edge,abs(g)); lip = clamp((S[ground].y-S[ground+1].y)/5.,0.,1.)*exp(-max(0.,g)/(3.4+2.*sin(p.x*.0071+float(ground)*1.3)))*.9; }
  float E = (sky.x*seen*lam+sky.y*open)*k+lip*sky.y*.7*sqrt(k), kind = own < 0 ? 0. : B[own].x; vec3 there = vec3(0.);
  if (kind > 1.5 && kind < 2.5 && has > 0.) there = textureLod(image,(p-view.xy)/(view.z*pic)+.5,max(0.,-log2(view.z*px))).rgb;
  return lit(E, own < 0 ? 0. : B[own].y, kind, there);
}
vec3 of(float E, float row){ return texture(ramp,vec2(sqrt(max(E,0.))/1.12,(row+.5)/3.)).rgb; }
// A photograph has its own colours, in the light and the shade that fall on the ground there.
vec3 colour(lit e, float late){ if (e.kind > 2.5) return last*clamp(.3+.74*sqrt(max(e.E,0.)),0.,1.12); if (e.kind > 1.5 && has > 0.) { vec3 s = of(e.E*real,0.)/of(1.,0.); return e.pic*mix(vec3(dot(s,vec3(.3,.59,.11))),s,.4); }
  return mix(mix(of(e.E*(1.-.8*late),0.),of(e.E,1.),smoo(.3,.9,late)),of(e.E,2.),e.warm); }
void main(){ vec2 p = (gl_FragCoord.xy*vec2(1.,-1.)+vec2(0.,size.y*px))/px-mid0; edge = 1e9; lit e = light(p);
  float w = 1.+uneven.x*(.2*worn(p*.0042)+.1*worn(p*.013+9.))+.035*worn(vec2(p.x*.05+p.y*.02,p.y*.09-p.x*.03))+.045*worn(p*.55); e.E *= w;
  // The day leaves across the ground, from the side away from the light: first shade, then the red. Straight from one to the other would be pink.
  float late = smoo(0.,1.,(uneven.y*1.6-.625-dot(p,sun.xy)/length(size)-.25*worn(p*.0031))/.35); vec3 k = colour(e,late);
  // Only an edge needs looking at more than once.
  if (edge*px < 1.3) { k = vec3(0.); for (int i=0;i<4;i++) { vec2 d = (i<2?vec2(.35,.17):vec2(-.17,.35))*(i%2==0?1.:-1.)/px; lit f = light(p+d); f.E *= w; k += colour(f,late)*.25; } }
  o = vec4(k+(grain(gl_FragCoord.xy)-.5)*.011, 1.); }`;

interface Held {
  texture: WebGLTexture;
  width: number;
  height: number;
}

/** Null where there is no WebGL. Throws when its shaders do not compile. */
export function makeGround(
  canvas: HTMLCanvasElement,
  colours: AroundColours
): AroundView | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;
  const life = new AbortController();

  const program = programOf(gl, VERT, FRAG);
  const { use, at } = readyOf(gl, program);
  use();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  );
  const corner = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  /** A texture on its own desk, with how it is read. */
  const texture = (
    desk: number,
    large: number,
    small = large,
    edge: number = gl.CLAMP_TO_EDGE
  ): WebGLTexture => {
    const own = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + desk);
    gl.bindTexture(gl.TEXTURE_2D, own);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, large);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
    return own;
  };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  texture(0, gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGB8,
    SHADES,
    3,
    0,
    gl.RGB,
    gl.UNSIGNED_BYTE,
    colours.ramps
  );
  texture(2, gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, N, MOST + 1);
  gl.uniform1i(at('ramp'), 0);
  gl.uniform1i(at('image'), 1);
  gl.uniform1i(at('edges'), 2);
  gl.uniform3fv(at('last'), coded(colours.last));

  const a = new Float32Array(MOST * 4);
  const b = new Float32Array(MOST * 4);
  const cuts = new Float32Array(STEPS * 4);
  const rows = new Float32Array(N * (MOST + 1));
  const pictures = new Map<string, Held | null>();
  let W = 1;
  let H = 1;
  return {
    size(width, full, screen, sharp) {
      W = width;
      H = full;
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(full * sharp);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at('mid0'), width / 2, screen / 2);
    },
    picture(src, come) {
      if (pictures.has(src)) return;
      pictures.set(src, null);
      // A picture that fills a tall place is drawn as wide as the window, and most of that is not seen.
      withBitmap(fileFor(src, canvas.width), life.signal, (image) => {
        const own = texture(
          1,
          gl.LINEAR,
          gl.LINEAR_MIPMAP_LINEAR,
          gl.MIRRORED_REPEAT
        );
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGB8,
          gl.RGB,
          gl.UNSIGNED_BYTE,
          image
        );
        gl.generateMipmap(gl.TEXTURE_2D);
        const { width, height } = image;
        pictures.set(src, { texture: own, width, height });
      }).then(come, () => {
        // The ground is there without it.
      });
    },
    draw({ c, layers, steps }, sun, photograph) {
      layers.forEach((one, i) => {
        a.set([one.H, one.k, one.roll, one.mean ?? 0], i * 4);
        b.set([one.kind, one.warm, one.seed, one.out ? 1 : 0], i * 4);
        rows.set(one.r, i * N);
        if (one.out) rows.set(one.out, MOST * N);
      });
      steps.forEach((step, i) => {
        cuts.set([step.y, step.H, step.k, step.seed], i * 4);
      });
      gl.activeTexture(gl.TEXTURE2);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        N,
        MOST + 1,
        gl.RED,
        gl.FLOAT,
        rows
      );
      gl.uniform2f(at('size'), W, H);
      gl.uniform2f(at('c'), ...c);
      gl.uniform1f(at('px'), canvas.width / W);
      gl.uniform1i(at('n'), layers.length);
      gl.uniform4fv(at('A[0]'), a);
      gl.uniform4fv(at('B[0]'), b);
      gl.uniform4fv(at('S[0]'), cuts);
      gl.uniform4f(at('sun'), sun.x, sun.y, sun.e, sun.w);
      gl.uniform2f(at('sky'), sun.I, sun.A);
      gl.uniform2f(at('uneven'), colours.uneven, sun.dusk);
      const held = photograph && pictures.get(photograph.src);
      if (photograph && held) {
        const { width, height } = held;
        const { x, y, scale } = lie(width, height, photograph.box);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, held.texture);
        gl.uniform3f(at('view'), x, y, scale);
        gl.uniform2f(at('pic'), width, height);
        gl.uniform1f(at('real'), photograph.light);
      }
      gl.uniform1f(at('has'), held ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      life.abort();
    },
  };
}
