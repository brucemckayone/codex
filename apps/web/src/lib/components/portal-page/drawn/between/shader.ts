/**
 * The slabs are real flat polygons, so an edge is as sharp as the screen
 * allows; the shader only works out how much light falls on each point of the
 * stone. There is one light. It comes through the gap from behind, rakes
 * across the next slab, and stops where the slab before it stands in the way.
 */
export const VERT = `#version 300 es
in vec4 a_at, a_on; out vec4 on; void main(){ on = a_on; gl_Position = a_at; }`;

export const FRAG = `#version 300 es
precision highp float;
in vec4 on; out vec4 o;
uniform int u_kind; uniform float u_side, u_tone, u_power, u_hue, u_seed, u_full;
uniform vec3 u_face, u_deep, u_warm, u_duo, u_day[4];
uniform sampler2D u_pic; uniform vec4 u_view; // the picture in the light: how much of it, its width over its height, how wide the space for it is, how much it is faded at its end
uniform vec4 u_hold; // the stone in the gap: its height, its half width, how dark its shadow is
uniform vec2 u_fade; uniform float u_turn, u_wide;
// A second light, which belongs to the practices. Which way it lies (0 across from the left, 1 down from the top, 2 up from the foot), where it begins, how late it is, how strong; and how far it gets at each place.
uniform int u_ln; uniform vec4 u_lk; uniform vec2 u_lp[14];
float hash(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
vec3 enc(vec3 c){ return mix(12.92*c, 1.055*pow(max(c, 1e-5), vec3(1./2.4)) - .055, step(.0031308, c)); }
// The darker the stone, the more of the brand's own dark there is in it. On a pale slab the shade is only warmer.
vec3 shade(float t){ float p = smoothstep(.2, .45, u_tone); return u_face*t*mix(vec3(1.), mix(u_deep, u_warm, p), mix(1. - smoothstep(.02, .5, t), pow(max(0., 1. - t), 1.3), p)); }
vec3 hour(float h){ h = clamp(h, 0., 1.)*3.; return h < 1. ? mix(u_day[0], u_day[1], h) : h < 2. ? mix(u_day[1], u_day[2], h - 1.) : mix(u_day[2], u_day[3], h - 2.); }
float grade(vec2 p, float f, float e){ return noise(vec2((p.x+e)*f, p.y*f*.8)) - noise(vec2((p.x-e)*f, p.y*f*.8)); }
// The stone's shadow, thrown a long way along the wall: where it starts, how high, how far it goes, how thick it is.
uniform int u_cn; uniform vec4 u_ca[2];
float thrown(float u, float v){ float s = 0.; for (int i = 0; i < u_cn; i++) { vec4 c = u_ca[i]; float q = (u - c.x)/c.z; if (q < 0. || q > 1.4) continue;
  float soft = .10 + .34*q, k = length(vec2(max(0., (q - .70)/.30), (v - c.y + .10*c.w*sin(q*7.))/(c.w*(.72 + .42*q)))); s = max(s, (1. - smoothstep(1. - soft, 1. + soft, k))*smoothstep(0., .10, q)*mix(.58, .34, q)); } return s; }
float far_(float p){ float r = u_lp[0].y; for (int i = 1; i < u_ln; i++) if (p > u_lp[i-1].x) { float t = clamp((p - u_lp[i-1].x)/max(u_lp[i].x - u_lp[i-1].x, 1e-4), 0., 1.); r = mix(u_lp[i-1].y, u_lp[i].y, t*t*(3. - 2.*t)); } return r; }
float stray(float p, float s){ return (noise(vec2(p*2.1, s)) - .5)*.085 + (noise(vec2(p*6.3, s + 4.)) - .5)*.032 + (noise(vec2(p*21., s + 9.)) - .5)*.008; }
void main(){
  vec3 c; float gone = 1. - thrown(on.x, on.y);
  if (u_kind == 0) {                       // a wall
    float u = on.x, v = on.y, R = on.w, d = u - on.z;
    float grain = (noise(vec2(u*4., v*3.) + u_seed)*.6 + noise(vec2(u*19., v*15.) + u_seed)*.4 - .5)*.05;
    // Not one even colour: a little lighter here and darker there, as skin or good paper is.
    float skin = ((noise(vec2(u*1.2, v*1.5) + u_seed*1.7) - .5)*.075 + (noise(vec2(u*3.1, v*2.6) - u_seed) - .5)*.035)*smoothstep(.2, .5, u_tone);
    c = shade(u_tone*(.96 + .08*smoothstep(-.7, .6, v) + grain*.7 + skin));
    if (R > 0.) {
      // On pale stone the light has an edge. On dark stone it goes down as the last of a day does.
      float x = max(d, 0.)/R, soft = mix(.42, .035, smoothstep(.1, .5, u_tone)), lit = (1. - smoothstep(1. - soft*.5, 1. + soft*.5, x + grain*.5))*smoothstep(0., .02, R), fall = 1./(1. + mix(1.5, .5, smoothstep(.1, .5, u_tone))*x*x*(1. - u_full));
      if (u_turn > 0.) fall = 1./(1. + .06*x*x);
      if (u_hold.z > 0.) { float b = .22 + d/(u_hold.y*6.); lit *= 1. - u_hold.z*(1. - smoothstep(1.05 - b*.6, 1.05 + b, abs(v - u_hold.x)/u_hold.y))*exp(-max(d, 0.)/(u_hold.y*11.)); }
      if (u_turn < .5) lit *= gone;
      // Light this low finds every unevenness in the stone. In the shade the same stone looks smooth.
      float dim = 1. - smoothstep(.1, .4, u_tone); vec3 pic = vec3(1.), hue = vec3(1.); float mine = 0.; vec2 p = vec2(u, v) + u_seed, p2 = mat2(.8, .6, -.6, .8)*p; float pat = 1. + (.10*grade(p, 5., .04) + .05*grade(p2, 23., .010) + .02*grade(p2, 71., .0034))*(.6 + .7*min(1., x))*mix(1., .4, u_full);
      if (u_view.x > 0.) { // the place beyond, thrown on the wall
        vec2 q = vec2(.5 + (d - .5*u_view.z)/u_view.y, .5 - v); float in_ = u_view.w > 0. ? 1. - smoothstep(u_view.z - u_view.w, u_view.z, d + 2.*stray(v, 7.)) : 1.;
        if (u_fade.y > 0.) in_ *= 1. - smoothstep(u_fade.x, u_fade.x + u_fade.y, .5 - v + 1.6*stray(u, 3.));
        vec3 tx = texture(u_pic, q).rgb; float ph = pow(dot(tx, vec3(.2126, .7152, .0722)), 1.2); pic = mix(vec3(1.), mix(u_duo, vec3(1.16), ph), u_view.x*in_); hue = pow(tx, vec3(2.2)) + .004; mine = min(1., u_view.x*in_*1.3); pat *= mix(1., .3 + .7*ph, u_view.x*in_*dim); }
      vec3 L = hour(u_hue + (1. - u_full)*mix(.20, .55, min(1., u_hue*3.))*pow(min(x, 1.2), 1.4));
      // Where it comes in it is still warm. Along the wall it has settled into the slab's own cream.
      float by = 1. - smoothstep(0., .62*u_wide, d); if (u_turn > 0.) L = hour(u_hue*(.04 + .96*by*by*clamp(.72 + .5*v + .3*(noise(vec2(u*.9, v*1.1)) - .5), 0., 1.)));
      // On dark stone it goes out through the brand's own colour, not through brown.
      float k = clamp(lit*fall*pat, 0., 1.); vec3 out_ = mix(vec3(1.), mix(u_deep, vec3(1.), k*sqrt(k)*vec3(1., 1., .84)), dim*(1. - u_turn));
      vec3 add = u_face*L*out_*pic*(lit*fall*pat*u_power*mix(.91, .99, dim)*(1. + grain));
      // A photograph in its own colours is as bright as this light makes it, and no brighter. Where that is lighter than it was taken, white is let in, as daylight does it, so it is never loud.
      if (mine > 0.) { const vec3 W = vec3(.2126, .7152, .0722); float Y = dot(add, W), P = dot(hue, W); vec3 k = hue*Y/P; if (Y > P) k = mix(k, hue + Y - P, .65); float top = max(k.r, max(k.g, k.b)); if (top > 1.) k = mix(vec3(Y), k, max(0., 1. - Y)/(top - Y)); add = mix(add, k, mine); }
      c = c*(1. - .86*lit*fall) + add;
      if (u_turn > .5) c *= mix(vec3(1.), pow(u_face, vec3(1.5))*.88, min(1., (1. - gone)*1.6)); // the stone's own shadow, thrown along it
    }
    // Close under the stone the slab is in its shade.
    if (u_hold.y > 0.) { float k = length(vec2(d/1.5, v - u_hold.x + .2*u_hold.y))/(u_hold.y*1.25); c *= mix(vec3(1.), pow(u_face, vec3(1.5))*.78, .85*exp(-k*k)); }
    if (u_ln > 0) {
      float p = u_lk.x < .5 ? v : u, r = far_(p), a = u_lk.x < .5 ? u - u_lk.y - .3*stray(v, 5.) : max(0., .5 + (u_lk.x < 1.5 ? -v : v)), pale = smoothstep(.1, .5, u_tone); r += stray(p, u_seed)*min(1., r/.25);
      float x = max(a, 0.)/max(r, 1e-3), soft = mix(u_lk.x > 1.5 ? 1.1 : .5, .035, pale), lit = (1. - smoothstep(1. - soft*.5, 1. + soft*.5, x + grain*.5))*smoothstep(.0, .05, r)*(u_lk.x < .5 ? smoothstep(0., mix(.25, .012, pale), a)*gone : u_lk.x > 1.5 && gone < 1. ? gone*smoothstep(u_lp[0].x, u_lp[0].x + .34, p)*(1. - smoothstep(u_lp[u_ln-1].x - .1, u_lp[u_ln-1].x, p)) : u_lk.x > 1.5 ? smoothstep(u_lp[0].x, u_lp[0].x + .34, p)*(1. - smoothstep(u_lp[u_ln-1].x - .1, u_lp[u_ln-1].x, p)) : 1.), fall = 1./(1. + mix(1.3, .35, pale)*x*x);
      float k = clamp(lit*fall*u_lk.w, 0., 1.); vec3 out_ = mix(mix(u_deep, vec3(1.), k*sqrt(k)*vec3(1., 1., .84)), vec3(1.), pale);
      c = c*(1. - .86*lit*fall*min(1., u_lk.w*1.4)) + u_face*out_*hour(u_lk.z + mix(.4, .2, pale)*pow(min(x, 1.2), 1.4))*(lit*fall*u_lk.w*mix(.99, .91, pale)*(1. + grain));
    }
  } else if (u_kind == 1) {                // a broken face. One looks at the light, the other away from it
    float w = on.x, v = on.y, rough = noise(vec2(w*3., v*7.) + u_seed)*.6 + noise(vec2(w*13., v*31.) + u_seed)*.4 - .5;
    // Worn stone has no corner. One face turns slowly out of the light, the other slowly into it, so neither is a band of its own.
    if (u_side < 0.) c = mix(shade(u_tone*mix(.93, mix(.12, .26, smoothstep(.2, .45, u_tone)), smoothstep(0., .8, w))*(1. + rough*.10)), u_face*u_day[0]*mix(.86, .60, smoothstep(0., .8, w)), u_full);
    else c = mix(u_face*hour(u_hue*(1. - .9*u_turn))*u_power*.99, hour(u_hue*.4*(1. - .8*u_turn))*mix(vec3(1.), u_face, .15), smoothstep(.1, 1., w))*(1. + rough*.03)*smoothstep(0., .03, on.z);
    if (u_hold.y > 0.) { float k = (v - u_hold.x)/(u_hold.y*1.2); c *= 1. - .42*exp(-k*k); }
  } else { c = hour(u_hue*mix(.55, .03, u_turn))*mix(vec3(1.), u_face, mix(.15 + .55*on.x*on.x, .9 + .1*on.x*on.x, u_full)); }   // the place the light comes from
  c = enc(clamp(c, 0., 1.)) + (hash(gl_FragCoord.xy) - .5)*.012;
  o = vec4(c, 1.);
}`;

/**
 * The one thing that stands for the person: a stone, caught in the gap. It is
 * the same stone all the way: the same shape underneath, the same pale vein.
 * `u_w` is how rough it is, from 1 (as it broke off) to 0 (as the way has worn
 * it). It is worked out for each point from how far away its surface is, so it
 * can turn as you pass it.
 */
export const STONE_VERT = `#version 300 es
uniform vec2 u_mid, u_half; out vec2 at;
void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.; at = vec2(c.x, -c.y)*1.6; gl_Position = vec4(u_mid + c*u_half*1.6, 0., 1.); }`;

export const STONE_FRAG = `#version 300 es
precision highp float;
in vec2 at; out vec4 o;
uniform float u_w, u_yaw, u_roll, u_side, u_px, u_seen, u_low, u_lie; uniform vec4 u_z; uniform vec3 u_back, u_key, u_amb;
const vec4 N[14] = vec4[14](vec4(.90,.22,-.38,.84), vec4(-.62,.46,-.64,.70), vec4(.16,-.92,-.36,.80), vec4(-.42,-.44,-.79,.74), vec4(.50,.02,-.86,.72), vec4(-.95,-.18,.24,.86), vec4(.70,-.66,.28,.92), vec4(.12,.98,.10,.78), vec4(.80,-.10,.58,.86), vec4(-.35,.40,.85,.84), vec4(.30,-.10,.95,.84), vec4(.08,.60,-.80,.66), vec4(-.72,-.66,-.20,.88), vec4(.56,.70,-.44,.80));
float hash(vec3 p){ vec3 a = fract(p*.1031); a += dot(a, a.zyx + 33.33); return fract((a.x + a.y)*a.z); }
float noise(vec3 p){ vec3 i = floor(p), f = fract(p), u = f*f*(3. - 2.*f); vec2 e = vec2(0., 1.);
  return mix(mix(mix(hash(i), hash(i + e.yxx), u.x), mix(hash(i + e.xyx), hash(i + e.yyx), u.x), u.y), mix(mix(hash(i + e.xxy), hash(i + e.yxy), u.x), mix(hash(i + e.xyy), hash(i + e.yyy), u.x), u.y), u.z); }
float sd(vec3 q){
  float k = mix(.24, .014, smoothstep(.1, 1., u_w)), top = -9., s = 0.; float d[14];
  for (int i = 0; i < 14; i++) { d[i] = dot(q, normalize(N[i].xyz)) - N[i].w; top = max(top, d[i]); }
  for (int i = 0; i < 14; i++) s += exp((d[i] - top)/k);
  float egg = length(vec3(q.x*(.95 + .14*q.y) + .05, q.y*1.32 + .10*q.x*q.x, q.z*1.05)) - .92;
  float n1 = noise(q*2.2 + vec3(9., 3., 5.)) - .5, n2 = noise(q*5.5 + vec3(0., 7., 0.)) - .5, n3 = noise(q*15. + vec3(0., 0., 4.)) - .5;
  return mix(egg, top + k*log(s), .30 + .70*smoothstep(0., .6, u_w)) + n1*mix(.10, .13, u_w) + (n2*.035 + n3*.016)*u_w + n3*.006;
}
/* What is too small to change its outline, only how the light catches it. */
float fine(vec3 q){ return noise(q*13.)*.022*(1. - .5*smoothstep(.012, .03, u_px)) + noise(q*31.)*.010*(1. - smoothstep(.008, .02, u_px)); }
vec3 enc(vec3 c){ return mix(12.92*c, 1.055*pow(max(c, 1e-5), vec3(1./2.4)) - .055, step(.0031308, c)); }
void main(){
  float cr = cos(u_roll), sr = sin(u_roll); vec2 p = vec2(at.x*cr - at.y*sr, (at.x*sr + at.y*cr)/1.12); float R = 1.42*1.42 - dot(p, p), cy = cos(u_yaw), sy = sin(u_yaw), near = 9., best = 0.;
  // Where it lies, it has a shadow under it, on the side away from the gap.
  float sh = u_lie*.46*smoothstep(1.12, .3, length((at - vec2(-.45, .28))*vec2(1., 1.2))); vec4 ground = vec4(enc(vec3(.075, .034, .024)), 1.)*sh*u_seen;
  float dg = u_z.x - 1.4*u_z.y; gl_FragDepth = clamp(.5*(dg*u_z.z + u_z.w)/dg + .5, 0., 1.);
  if (R < 0.) { if (sh < .004) discard; o = ground; return; }
  float z = -sqrt(max(R, 0.)), end = -z; bool hit = false; vec3 q;
  #define Q(z) vec3(p.x*cy - (z)*sy, p.y, p.x*sy + (z)*cy)
  for (int n = 0; n < 44; n++) { float d = sd(Q(z)); if (d < near) { near = d; best = z; } if (d < .004) { hit = true; break; } z += d*.82; if (z > end) break; }
  float cover = hit ? 1. : 1. - smoothstep(0., 1.6*u_px, near);
  if (cover < .01) { if (sh < .004) discard; o = ground; return; }
  #define T(e) (sd(q + e) + fine(q + e))
  q = Q(best); vec2 e = vec2(1., -1.)*.012; vec3 g = e.xyy*T(e.xyy) + e.yyx*T(e.yyx) + e.yxy*T(e.yxy) + e.xxx*T(e.xxx), nq = normalize(g), n = vec3(nq.x*cy + nq.z*sy, nq.y, -nq.x*sy + nq.z*cy); n.xy = vec2(n.x*cr + n.y*sr, -n.x*sr + n.y*cr);
  float mott = noise(q*7.), band = dot(q, vec3(.34, .86, -.38)) + .16 + .26*(noise(q*2.1 + vec3(0., 0., 8.)) - .5) + .03*(noise(q*9.) - .5), wide = mix(.052, .028, u_w)*(.25 + 1.2*noise(q*1.7 + vec3(5., 0., 1.)));
  float vein = (1. - smoothstep(wide*.75, wide*1.15 + u_px, abs(band)))*mix(1., smoothstep(.42, .62, noise(q*3.3 + vec3(2., 0., 0.))), smoothstep(-.5, .7, u_w))*(.45 + .55*noise(q*13. + vec3(0., 0., 6.)))*smoothstep(.05, .35, -n.z);
  vec3 al = mix(vec3(.212, .196, .188)*mix(.98, .86, u_w)*(.62 + .52*mott + .24*noise(q*23.)), vec3(.80, .75, .68), vein);
  float back = pow(max(0., (n.z*.92 + n.x*u_side + .42)/1.42), 1.6), key = max(0., n.x*.72 - n.y*.35 - n.z*.45), sheen = pow(max(0., dot(n, vec3(.34, -.52, -.78))), mix(18., 5., u_w))*mix(.10, .03, u_w);
  vec3 c = al*(u_back*back + u_key*key + u_amb*mix(.775 - .225*n.y, .30 + .9*max(0., n.y), u_low) + u_back*u_low*.42*pow(max(0., n.y*.8 + n.x*.5 - n.z*.1), 1.7)) + sheen*u_key; // at the lowest point all the light comes from under it
  o = vec4(enc(clamp(c, 0., 1.)), 1.)*cover*u_seen + ground*(1. - cover);
  float d = u_z.x + best*u_z.y; gl_FragDepth = clamp(.5*(d*u_z.z + u_z.w)/d + .5, 0., 1.);
}`;
