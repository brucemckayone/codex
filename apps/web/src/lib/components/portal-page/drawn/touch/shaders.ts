/**
 * The shaders of "Where you touch": the wall, the place behind it, and the
 * light between them. `inside.ts` runs them.
 *
 * The broken stone is slow to work out, so it is drawn once, in pieces as wide
 * as the page, and after that only moved (BAKE makes a piece, MOVED lays it
 * down). A piece holds no colour: only where the wall ends, how far back in it
 * each bit of stone lies, and how much of the light outside reaches it. So the
 * light can go on changing, and a hand can push an edge aside, and nothing is
 * drawn again. The thin lines and the lowest line of all are worked out as
 * they are shown (LIVE); they are small.
 *
 * An edge breaks by the same sums as in `shape.ts`. Change one, change both.
 */

/** How many pixels either side of an edge a piece still knows how far off the edge is. */
const NEAR = 12;
/** The most pieces one drawing can lay down. */
export const COUNT = 24;

const COMMON = `#version 300 es
precision highp float; precision highp sampler2DArray;
out vec4 o;
uniform float u_dpr, u_time, u_deep;          // u_deep: how far off the wall is, in pixels
uniform vec4 u_o, u_m, u_e;                   // the opening on the page: left, top, right, bottom. How its edges are worn: how far they wander, how long they take, which way, how soft the corners are. Where the eye is, across and down; how thick the wall is; how far a level one bows
uniform int u_side; uniform vec3 u_st; uniform highp sampler2D u_course;   // 1 when its sides have their own course down the page (0: it lies level, 2: it stands upright); where that starts, how long it is, in how many steps
uniform vec4 u_give;                          // where the wall gives way to a hand: where along the edge, how wide, how far; which edge
uniform sampler2D u_rock;
const vec3 W = vec3(.2126,.7152,.0722);
float hash(vec2 p){ vec3 a = fract(vec3(p.xyx)*.1031); a += dot(a, a.yzx+33.33); return fract((a.x+a.y)*a.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=mat2(.8,.6,-.6,.8)*p*2.03+1.7; a*=.5; } return v; }
vec4 course(float y, int row){ float f = clamp((y-u_st.x)/u_st.y,0.,1.)*(u_st.z-1.), i = floor(f); return mix(texelFetch(u_course,ivec2(int(i),row),0), texelFetch(u_course,ivec2(int(min(i+1.,u_st.z-1.)),row),0), f-i); }
// How an edge breaks. The same sums as shape.ts.
float chip(float x){ float f = fract(x*.159155); return (f < .8 ? f/.8 : (1.-f)/.2)*2.-1.; }
vec2 bed(float z){ float u = pow(clamp(z,0.,.9999),.8)*4., j = min(floor(u),3.); return vec2(j, smoothstep(.7,1.,u-j)); }
float one(float t, float j, float s){ return .11*sin(t*1.9+j*2.4+s*1.3) + .08*chip(t*3.7+j*4.1+s*2.2); }
float wander(float t, float s, float z, vec2 b){ float rough = .5+.5*sin(t*1.31+s*2.1); return .6*sin(t+s+z*.5) + .2*sin(t*2.17+s*1.7+1.3) + rough*(.17*chip(t*5.3+s*3.1)+.075*chip(t*13.1+s*5.3)) + .022*chip(t*31.+s*7.) + mix(one(t,b.x,s),one(t,b.x+1.,s),b.y); }
float peak(float u){ float d = u-u_give.x, a = abs(d)/(u_give.y*(d < 0. ? 1.35 : .72)), f = clamp(5./u_give.y,.007,.045); return exp(-pow(a,1.7))*(1.+.09*chip(u*f+2.)+.03*chip(u*f*3.1+1.)) + .10*exp(-a*.55); }
int g_side = 0;
float gives(vec2 q){ g_side = int(u_give.w); return u_give.z > 0. ? u_give.z*peak(g_side == 1 || g_side == 2 ? q.y : q.x) : 0.; }   // how far the wall has given way here
vec4 room(vec2 q, float z){ vec4 n = u_o, m = u_m; float bow = u_e.w; if (bow > 0.) { float t = q.x/m.y*2.7; q.y -= bow*(.75*sin(t+m.z+9.)+.25*sin(t*2.6+m.z)); } vec2 lr = n.xz; float A = m.x; if (u_side == 1) { vec4 c = course(q.y,0); lr = c.xy; A *= c.z; }   // how far inside each of its four edges this is, at this depth
  vec2 b = bed(z); float lip = .9*(1.-((b.x+b.y)*.8+z*.8)*.25), ty = q.y/m.y*6.2832, tx = q.x/m.y*6.2832, near = 3.*m.x+m.w, k = gives(q); vec4 d = vec4(q.x-lr.x, q.y-n.y, lr.y-q.x, n.w-q.y); if (k > 0.) { if (g_side == 0) d.y += k; else if (g_side == 1) d.x += k; else if (g_side == 2) d.z += k; else d.w += k; }
  if (abs(d.x) < near) d.x += A*(lip-wander(ty,m.z,z,b)); if (abs(d.z) < near) d.z += A*(lip-wander(ty,m.z+2.3,z,b)); if (abs(d.y) < near) d.y += m.x*(lip-wander(tx,m.z+4.6,z,b)); if (abs(d.w) < near) d.w += m.x*(lip-wander(tx,m.z+6.9,z,b)); return d; }
float inside(vec4 d){ float r = u_m.w; vec2 a = vec2(min(d.x,d.z),min(d.y,d.w)); return min(a.x,a.y) > r || r < 1. ? min(a.x,a.y) : r-length(max(r-a,0.)); }
float lit(float s, float w){ return 1.-s/sqrt(s*s+w*w); }                       // how much of an opening w across a face still sees, s behind it
// The stone, as drawn once by STONE below: which way each broken face leans, across and down, and the grain over them all.
vec3 rock(vec2 g){ return textureLod(u_rock, g/512., max(0.,log2(2./u_dpr))).rgb; }
uniform vec3 u_clay;                                                             // what this earth does to white light
vec2 eye(float y){ return u_side == 1 ? vec2(course(y,1).z, min(y,u_e.y)) : u_e.xy; }
float g_z, g_least; vec2 g_at; vec4 g_d;                                        // where a line of sight meets the stone: how far back, 1 when it goes right through; and how near it came
void look(vec2 p, float T){ vec2 e = eye(p.y); g_z = 2.; g_least = 1e6; g_at = p; g_d = vec4(1.);
  for (int i=0;i<13;i++){ float z = float(i)/12., k = 1.+z*T; vec2 b = e+(p-e)*k; vec4 r = room(b,z); float w = inside(r)/k; g_least = min(g_least,w); if (w < 0. && g_z > 1.5) { g_z = z; g_d = r; g_at = b; } }
  if (g_z < 1.5 && g_z > 0.) { float a = g_z-.0834, b = g_z; for (int i=0;i<6;i++){ float z = .5*(a+b), k = 1.+z*T; vec2 q = e+(p-e)*k; vec4 r = room(q,z); if (inside(r) < 0.) { b = z; g_d = r; g_at = q; } else a = z; } g_z = b; }
  if (g_z > 1.5) { g_z = 1.; g_at = p; g_d = room(e+(p-e)*(1.+T),1.); } }
int face_(){ float lo = min(min(g_d.x,g_d.y),min(g_d.z,g_d.w)); return lo == g_d.x ? 0 : lo == g_d.z ? 1 : lo == g_d.y ? 2 : 3; }
// How much of the light outside reaches this bit of stone: how wide the opening is, how far back it lies, which way it leans.
float reach(vec2 p, float T, int side, out float wide){ bool up = side < 2; vec2 size = u_o.zw-u_o.xy; if (u_side == 1) { vec2 w = course(g_at.y,0).xy; size.x = max(w.y-w.x,1.); } float more = gives(g_at); if (more > 0.) { if (g_side == 1 || g_side == 2) size.x += more; else size.y += more; }
  float s = (1.-g_z)*T*u_deep, along = up ? g_at.y-u_o.y : g_at.x-u_o.x, all_ = up ? size.y : size.x; wide = up ? size.x : size.y; along = clamp(along,1.,max(all_-1.,1.));
  float E = lit(s+1.5, min(wide, u_deep*2.))*.5*(along/sqrt(along*along+s*s+4.) + (all_-along)/sqrt((all_-along)*(all_-along)+s*s+4.));
  vec4 a = room(g_at,min(g_z+.04,1.)), b = room(g_at,max(g_z-.04,0.)); float narrow = ((side==0?b.x:side==1?b.z:side==2?b.y:b.w)-(side==0?a.x:side==1?a.z:side==2?a.y:a.w))/max(.08*T*u_deep,3.), turn = side == 3 ? 1.2 : side == 2 ? .5 : .8;
  vec2 inw = side == 0 ? vec2(1,0) : side == 1 ? vec2(-1,0) : side == 2 ? vec2(0,1) : vec2(0,-1), sun = vec2(inw.x == 0. ? .4 : inw.x, inw.y-.7); vec3 S = rock(p); float h = S.b;
  float lean = clamp(.86+.7*dot(S.rg-.5,sun)+1.9*(h-rock(p+inw*2.5).b)+1.3*(h-rock(p-vec2(0.,2.5)).b),.12,1.8)*clamp(1.-narrow*.42,.62,1.14);
  return pow(max(E,0.),1.7)*turn*lean*(.72+.52*h)*.27*mix(.62,1.,smoothstep(.08,.32,T)); }
`;

/** A piece of stone: how far this is inside the front of the wall, how much light reaches it, how far back it lies, how far it is inside the back of the wall. */
export const BAKE = `${COMMON}
uniform vec2 u_piece;                          // where on the page the piece begins, and how many of its own pixels there are to one of the page's
void main(){ vec2 p = vec2(gl_FragCoord.x/u_piece.y, u_piece.x+gl_FragCoord.y/u_piece.y); float front = inside(room(p,0.)); if (front < -${NEAR}.) { o = vec4(0.); return; }
  float T = u_side == 1 ? course(p.y,1).x : u_e.z, wide; look(p,T); float k = g_least > ${NEAR}. ? 0. : reach(p,T,face_(),wide);
  o = vec4(.5+front/${2 * NEAR}., sqrt(clamp(k*.5,0.,1.)), g_z, .5+g_least/${2 * NEAR}.); }`;

/** The place. T is how light it is, before it has any colour. */
const PLACE = `
uniform vec2 u_size; uniform float u_y0;       // the canvas, and where on the page it begins
uniform vec3 u_w0, u_w1;                       // the wall's colour at the top and at the bottom of the canvas
uniform vec3 u_low, u_mid, u_high, u_l0, u_l1, u_l2, u_leaf, u_drawn, u_full;   // the family, dark to light; the dawn; dry grass; what the tree is drawn in, at first and at the end
uniform sampler2D u_tree, u_others, u_ground, u_pic; uniform vec4 u_t, u_air;   // where the tree's foot is, how tall it is, how plain; how plain the others are, how deep in mist the ground is (0 to -1), how green it is (or, below nothing, how strongly the grass is drawn on the paper), and how wide the row of others is
uniform vec4 u_rp; uniform vec2 u_kp;                       // a creator's picture: where it lies; how light it is taken, and where its horizon is
uniform vec4 u_lay, u_mix;                     // how much haze, how much light lies in the air, how far the dawn has come, how far the morning has. How much of the picture there is; how light it all is (the last)
uniform vec4 u_see; uniform vec3 u_soft; uniform vec2 u_past;       // where on the page a creator's picture comes out of the mist: left, top, right, bottom; how wide its edges of mist are across and down (nothing: it is everywhere), and how much mist still lies on it; and where, beside words, its left side has to be further in: from where across, down to where
uniform float u_free;                          // the others stand to the right of this, clear of small words
uniform float u_paper;                         // how light the paper is
uniform float u_only;                          // 1 when what is behind is only light
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 even(vec3 c){ return c/max(dot(c,W),1e-3); }
vec3 tint(float T){ return T*even(mix(mix(u_low, u_mid, smoothstep(0.,.20,T)), u_high, smoothstep(.10,.55,T))); }
// The dawn: a very large light that stays low, near the ground, and takes its time. v is how far above the horizon this is, in screens. The paper has the rest of the sky.
vec3 dawn(vec3 c, float v){ if (u_lay.z <= 0.) return c; float T = dot(c,W), slow = .5+.5*sin(u_time*.105), reach = .19+.05*slow, glow = v > 0. ? exp(-pow(v/reach,1.6)) : exp(v*5.);
  vec3 sky = even(mix(u_l0, u_l1, smoothstep(.0,.26+.05*slow,v))); return mix(c, T*mix(even(u_high), sky, .92), u_lay.z*glow*(1.-.55*u_lay.w)*smoothstep(.10,.42,T)); }
// A drawing on paper: the colours are mixed as the eye does it, so it stays red however faint it is.
vec3 drawn(vec3 c, float k){ vec3 m = mix(sqrt(max(c,0.)), sqrt(mix(u_drawn,u_full,u_lay.w)), k); return k > 0. ? m*m : c; }
float tree(vec2 p){ if (u_t.w <= 0.) return 0.; vec2 q = (p-u_t.xy)/u_t.z; if (abs(q.x) > .6 || q.y > .05 || q.y < -1.05) return 0.; float h = max(-q.y,0.); q.x += h*h*.010*sin(u_time*.62+h*2.)+h*.004*sin(u_time*1.7+h*9.+q.x*7.); vec2 v = vec2(.435+q.x,.944+q.y*.9); return v.x < 0. || v.x > 1. ? 0. : u_t.w*mix(.50,1.,smoothstep(-.01,.24,h))*textureLod(u_tree, v, max(0.,log2(float(textureSize(u_tree,0).x)/(u_t.z*u_dpr)))).r; }
// One row of the others, a long way back: their feet are lost.
float other(vec2 p, float size, float d, float from, float f){ float w = u_air.w*size; vec2 v = vec2((p.x-u_t.x)/w+from, 1.+d*u_t.z/(w*.205)); return v.y < 0. || v.y > 1. ? 0. : textureLod(u_others, v, 1.2+max(0.,log2(float(textureSize(u_others,0).x)/(w*u_dpr)))).r*smoothstep(.98,.42,v.y)*(.45+.55*f); }
// Mist, the others in it, and leaves on the ground. Everything is measured in trees from the tree's foot.
vec3 own(vec2 p, float haze, bool soft, float tr){ vec2 q = (p-u_t.xy)/u_t.z; float d = q.y+.10, f = soft ? .5 : smoothstep(.24,.76,fbm(q*vec2(.33,.50)+vec2(u_time*.026,-u_time*.009)));
  float T = u_paper*mix(.925,1.01,f)+.012*(hash(floor((p-u_t.xy)*vec2(.5,2.)))-.5);   // parchment: a little uneven, and hardly any fibre
  if (!soft && u_air.x > 0.) { float a = u_air.x*(u_free > 0. ? smoothstep(u_free, u_free+.07*u_size.x, p.x) : 1.); if (a > 0.) T *= (1.-.44*a*other(p, 1., d, .508, f))*(1.-.24*a*other(p, .54, d+.035, .13, f)); }
  float g = smoothstep(-.02,.56,d), leaf = .34; if (g > 0.) { if (!soft) { vec2 v = vec2(q.x/3.4+.31, d/1.72); leaf = mix(textureLod(u_ground, v, max(0.,log2(float(textureSize(u_ground,0).x)/(3.4*u_t.z*u_dpr)))).r, .34, smoothstep(.16,0.,d)); }
    float G = .026+.62*leaf*leaf; T = mix(T, G, g*(1.-.26*f*(1.-smoothstep(.3,1.2,d)))*(1.+.97*u_air.y)); }
  float air = max(haze,u_lay.y); T = mix(T,.45+.47*T,air); vec3 c = tint(T); if (u_air.z > 0.) c = mix(c, T*u_leaf, u_air.z*smoothstep(.50,.14,T)); else if (u_air.z < 0.) { c = mix(sqrt(max(c,0.)), sqrt(mix(u_drawn,u_mid,.6)), -u_air.z*g*(1.-.65*smoothstep(.10,.55,leaf))); c *= c; } c = dawn(c, (u_t.y-.10*u_t.z-p.y)/u_size.y); return drawn(c, tr*(1.-.42*air)); }
vec3 fine(sampler2D t, vec2 u){ vec2 S = vec2(textureSize(t,0)), p = u*S, c = floor(p-.5)+.5, f = p-c, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w = w1+w2, a = (c-1.)/S, b = (c+w2/w)/S, d = (c+2.)/S;
  float p1 = w.x*w0.y, p2 = w0.x*w.y, p3 = w.x*w.y, p4 = w3.x*w.y, p5 = w.x*w3.y;
  vec3 s = (textureLod(t,vec2(b.x,a.y),0.).rgb*p1 + textureLod(t,vec2(a.x,b.y),0.).rgb*p2 + textureLod(t,b,0.).rgb*p3 + textureLod(t,vec2(d.x,b.y),0.).rgb*p4 + textureLod(t,vec2(b.x,d.y),0.).rgb*p5)/(p1+p2+p3+p4+p5);
  return clamp(s + (s-textureLod(t,u,1.8).rgb)*.42, 0., 1.); }
// A colour as bright as the light here makes it. Where that is lighter than it was taken, some white is let in, as mist does it, so it is never loud.
vec3 kept(vec3 c, float T){ c += .002; float L = dot(c,W); vec3 h = c*T/L; if (T > L) h = mix(h, c+T-L, .55); float m = max(h.r,max(h.g,h.b)); return m > 1. ? mix(vec3(T), h, (1.-T)/(m-T)) : h; }
// A picture's own colour at the brightness this light gives it, as far as the mist lets it through; and past that, one family of colour, from the wall's dark to bone.
vec3 grade(vec3 c, float haze){ c *= u_kp.x; float L = max(dot(c,W),1e-4), s = L*pow(L/.09,.30), T = .97*s/(s+.5); T = mix(T,.45+.47*T,haze); return mix(tint(T), kept(c,T), 1.-haze*haze); }
vec3 picture(vec2 p, float haze, bool soft, float tr, float m){ vec2 u = (p-u_rp.xy)/u_rp.zw; bool out_ = u_soft.x > 0.; if (out_) haze = max(u_soft.z, .62*(1.-smoothstep(.1,1.,m))); float tm = u_time, air = out_ ? .09+.91*haze : max(haze,u_lay.y); if (soft) return dawn(grade(lin(textureLod(u_pic,u,5.5).rgb),air), u_kp.y-u.y);
  float up = u_rp.w*u_dpr/float(textureSize(u_pic,0).y), lod = max(0., -log2(up));
  vec2 q = vec2(u.x*u_rp.z/u_rp.w, u.y);
  vec3 c; if (haze > .03) { float l = max(lod, haze*4.6); vec2 h = .75*exp2(l)/vec2(textureSize(u_pic,0)); c = .25*(lin(textureLod(u_pic,u+h*vec2(1,.4),l).rgb)+lin(textureLod(u_pic,u+h*vec2(-.4,1),l).rgb)+lin(textureLod(u_pic,u-h*vec2(1,.4),l).rgb)+lin(textureLod(u_pic,u-h*vec2(-.4,1),l).rgb)); }
  else c = lin(up > 1.15 ? fine(u_pic,u) : textureLod(u_pic,u,lod).rgb);
  c *= .84+.32*smoothstep(.2,.8,noise(q*1.5+vec2(tm*.045,tm*.016))); c = dawn(grade(c,air), u_kp.y-u.y)*(1.+(hash(gl_FragCoord.xy)-.5)*.13*clamp(up-1.1,0.,1.2)*(1.-min(haze*1.3,1.))); return drawn(c, tr*(1.-.42*air)); }
// How much of it can be seen here. Mist lies in long level drifts, and they move: they are what bounds it, never a line.
float seen(vec2 p){ if (u_soft.x <= 0. || u_mix.x <= 0.) return u_mix.x; float low = fbm(p*vec2(.0016,.0062)+vec2(u_time*.017,-u_time*.004)), fine_ = fbm(p*vec2(.0046,.0150)+vec2(-u_time*.011,3.)); vec2 q = p+(vec2(low,fine_*.6+low*.4)-.5)*u_soft.xy*vec2(1.5,1.1);
  vec4 e = clamp(vec4(q.x-mix(u_past.x, u_see.x, smoothstep(u_past.y, u_past.y+u_soft.y, q.y)), q.y-u_see.y, u_see.zw-q)/u_soft.xyxy, 0., 1.); e = e*e*(3.-2.*e); return smoothstep(.30*fine_, .30*fine_+.72, e.x*e.y*e.z*e.w*u_mix.x); }
vec3 there(vec2 p, float haze, bool soft){ float m = soft && u_soft.x > 0. ? 0. : seen(p)*(u_side == 1 ? course(p.y,1).y : 1.), tr = soft ? 0. : tree(p); vec3 c = vec3(0.); if (m < .999) c += (1.-m)*own(p,haze,soft,tr); if (m > .001) c += m*picture(p,haze,soft,tr,m); return c*u_mix.w; }
// Further down, the place is only light.
vec3 beyond(vec2 p, float haze, bool soft){ float plain = u_side == 1 ? course(p.y,0).w : u_only; if (plain < .001) return there(p,haze,soft); vec3 f = even(u_high)*(.73+.12*fbm(vec2(p.x*.0024+u_time*.02,p.y*.0032-u_time*.012)))*u_mix.w; return plain > .999 ? f : mix(there(p,haze,soft), f, plain); }
vec3 stone(vec2 g, float z, float k, vec3 wall, vec3 L){ return wall*mix(.95,.55,z)*(.6+.7*rock(g).b)+L*u_clay*k; }
vec4 shown(vec3 c, float a){ return vec4((pow(max(c,0.),vec3(1./2.2))+(hash(gl_FragCoord.xy+3.)-.5)/255.)*a, a); }
vec2 here(){ return vec2(gl_FragCoord.x, u_size.y*u_dpr-gl_FragCoord.y)/u_dpr+vec2(0.,u_y0); }
`;

/** Lays the pieces down where they belong just now, with the place behind them. */
export const MOVED = `${COMMON}${PLACE}
uniform sampler2DArray u_pieces; uniform vec4 u_cut; uniform int u_layer[${COUNT}];   // how wide and how tall a piece is, how much it overlaps the next, and which is the first in the list
uniform vec2 u_move;                           // how far an upright one has still to come in; how much deeper the upper edge of a level one looks from here than when it was drawn
vec4 piece(vec2 q){ float i = floor(q.y/u_cut.y); int k = int(i-u_cut.w); if (k < 0 || k >= ${COUNT} || u_layer[k] < 0) return vec4(-1.); return textureLod(u_pieces, vec3(q.x/u_cut.x, (q.y-i*u_cut.y+u_cut.z)/(u_cut.y+2.*u_cut.z), float(u_layer[k])), 0.); }
void main(){ vec2 p = here(), q = p; vec4 n = u_o; float g = gives(p), px = .5/u_dpr, deep = 1e6; vec2 inw; vec4 lower = vec4(1.); bool level = false, lip_ = false, clear_ = false;
  if (u_side == 1) { vec4 c = course(p.y,0), s = course(p.y,2); float mid = .5*(c.x+c.y); bool left = p.x < mid+.5*(s.x+s.y); q.x -= left ? s.x : s.y; if (g_side == 1 && left) q.x += g; if (g_side == 2 && !left) q.x -= g; if (g_side == 3) q.y -= g; q.x = left ? min(q.x,mid) : max(q.x,mid); deep = min(min(q.x-c.x,c.y-q.x)-u_m.x*2.-course(p.y,1).x*300.,n.w-q.y-u_m.x*2.-150.); inw = vec2(left ? 1. : -1.,0.); }
  else if (u_side == 2) { q.x -= u_move.x; if (g_side == 1) q.x += g; if (g_side == 3) q.y -= g; inw = vec2(1.,0.); }
  else { // The upper lip of a level opening looks deeper or shallower from here than when it was drawn; its lower edge doesn't. In a short opening the two were drawn over each other, so each is read from its own place.
    float half_ = .5*(n.y+n.w), foot = n.y+max(u_e.y-n.y,0.)*u_e.z/(1.+u_e.z)+2.*u_m.x, most = min(foot, n.w-2.4*u_m.x+1.6*u_m.x*(fbm(vec2(p.x*.011+n.y,3.))-.5)), up = n.y+(p.y-n.y+(g_side == 0 ? g : 0.))/u_move.y; bool top = p.y < half_; if (g_side == 3 && !top) q.y -= g;
    lower = piece(q); lip_ = up < most; clear_ = !lip_ && p.y < foot; if (lip_) q.y = up; level = true; inw = vec2(0.,top ? 1. : -1.); if (top) lower.x = 1.; }
  vec4 t = piece(q); if (level && t.x >= 0. && lower.x >= 0.) { if (lip_) t.x = min(t.x, lower.x); if (clear_) t = vec4(t.x, 0., 1., 1.); } if (t.x < 0.) { vec4 d = vec4(q.x-n.x,q.y-n.y,n.z-q.x,n.w-q.y); if (u_side == 1) { vec4 c = course(q.y,0); d.x = q.x-c.x; d.z = c.y-q.x; } t = min(min(d.x,d.z),min(d.y,d.w)) > 0. ? vec4(1.,0.,1.,1.) : vec4(0.); }
  if (u_side == 1 && q.x > u_cut.x) t.x = min(t.x, .5+(course(q.y,0).y-q.x)/${2 * NEAR}.);   // while it opens, its right side is read from past the screen, where no piece was drawn: it ends where its course does
  float cov = smoothstep(-px,px,(t.x-.5)*${2 * NEAR}.); if (cov <= 0.) { o = vec4(0.); return; }
  float open = smoothstep(-px,px,(t.w-.5)*${2 * NEAR}.), way = min(1.,g/(u_deep*.21)); if (way > .001) { float cut = 1.-.72*way; open = max(open, smoothstep(cut-.012,cut+.012,t.z)); }   // where it gives way it is thinner: the back of it has fallen
  vec3 c = vec3(0.); if (open < 1.) { float wide = u_side == 1 ? course(p.y,0).y-course(p.y,0).x : u_side == 2 ? u_deep : n.w-n.y; c = stone(q, t.z, t.y*t.y*(u_side == 1 ? 1.5 : 1.8), mix(u_w0,u_w1,(p.y-u_y0)/u_size.y), beyond(p+inw*min(max(wide,0.),u_deep)*.13, u_lay.x, true)); }
  if (open > 0.) c = mix(c, beyond(p,u_lay.x,false), open); o = shown(c,cov); }`;

/** The thin ones, worked out as they are shown. */
export const LIVE = `${COMMON}${PLACE}
uniform float u_ground_;                       // how much light lies on the ground in front of it
float spill(float d, float h, float far){ return mix(exp(-d/(9.+h*.55)), .55*exp(-d/26.) + .45*exp(-d/170.), far); }
void main(){ vec2 p = here(); vec4 n = u_o; vec3 wall = mix(u_w0,u_w1,(p.y-u_y0)/u_size.y); bool low = u_ground_ >= 1.; float px = .5/u_dpr; vec4 rr = room(p,0.); float inn = inside(rr); o = vec4(0.);
  if (inn > -px) { float way = min(1.,gives(p)/(u_deep*.21)), T = low ? u_e.z+.34*way : u_e.z*(1.-.72*way), wide; look(p,T); float open = smoothstep(-px,px,g_least); vec3 c = vec3(0.);
    if (open < 1.) { int side = face_(); float k = reach(p,T,side,wide); vec2 e = u_e.xy, inw = side == 0 ? vec2(1,0) : side == 1 ? vec2(-1,0) : side == 2 ? vec2(0,1) : vec2(0,-1); c = stone(p, g_z, k, wall, beyond(e+(g_at-e)/(1.+T)+inw*min(wide,u_deep)*.16/(1.+T), u_lay.x, true)); }
    if (open > 0.) c = mix(c, beyond(p,u_lay.x,false), open); o = shown(c, smoothstep(-px,px,inn)); }
  if (inn < px && u_ground_ > 0. && rr.y > rr.w) { // light that has come under the wall, along the ground towards the reader
    float up = low ? gives(p) : 0., d = max(-rr.w,0.), h = max(n.w-n.y,1.)+up, ends = min(p.x-n.x, n.z-p.x), I = min(u_ground_,1.)*spill(d,min(h,40.),step(1.,u_ground_))*smoothstep(-60.,160.,ends)*(1.+min(up/u_deep*7.,1.1)); vec3 L = beyond(vec2(p.x,n.w-h*.5), u_lay.x, true);
    float dirt = .45+.62*fbm(vec2(p.x*.011,p.y*.050))+.34*noise(vec2(p.x*.16,p.y*.42)); vec3 lit_ = wall + L*u_clay*I*dirt*.115; o.rgb += (pow(lit_,vec3(1./2.2))-pow(wall,vec3(1./2.2)))*(1.-o.a); } }`;

/** The stone. Drawn once into a tile of its own, 512 across, and used for every broken face and for the wall itself. */
export const STONE = `#version 300 es
precision highp float;
out vec4 o;
float hash(vec2 p){ vec3 a = fract(vec3(p.xyx)*.1031); a += dot(a, a.yzx+33.33); return fract((a.x+a.y)*a.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=mat2(.8,.6,-.6,.8)*p*2.03+1.7; a*=.5; } return v; }
// Broken stone. Each face leans one way and takes the light by its lean; the grain lies over all of them. It is solid: wherever the wall breaks, this is what was inside.
vec2 facet(vec2 g, vec2 S){ vec2 v = g/S + (vec2(noise(g*.05+vec2(4.,0.)), noise(g*.05+vec2(0.,8.)))-.5)*.35, i = floor(v), f = v-i, r = vec2(0.); float m = 9.;
  for (int y=-1;y<2;y++) for (int x=-1;x<2;x++) { vec2 c = vec2(x,y), e = vec2(hash(i+c+vec2(31.,7.)), hash(i+c+vec2(3.,57.))), d = c+e-f; float q = dot(d,d); if (q < m) { m = q; r = fract(e*vec2(7.3,5.7))-.5; } } return r; }
float grain(vec2 g){ return .62*fbm(g*.045+vec2(7.,0.)) + .16*noise(g*.19) + .12*noise(g*.48); }
void main(){ vec2 g = gl_FragCoord.xy*.5+vec2(37.,11.), a = .60*facet(vec2(g.x+.35*g.y,g.y-.2*g.x), vec2(58.,84.))+.36*facet(vec2(g.x-.3*g.y+90.,g.y+40.), vec2(23.,31.)); o = vec4(a+.5, grain(g), 1.); }`;

export const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;
