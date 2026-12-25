/**
 * The lake before sunrise: the same hand, the same colours and the same water
 * as the front page's land (`../land/shader`), earlier in the day. Night is
 * not a colour here. It is the sky's own lines closed up until no paper shows,
 * and light is those lines letting go.
 *
 * PORTED AS IT WAS from the prototype (`front/signin/shader.js`), which the
 * owner approved: a number changed here changes the picture. The one thing
 * written another way is a smoothstep whose edges fall, which the language
 * leaves undefined: it is one less the same curve, rising.
 *
 *   u_h       how far down the horizon is; u_sun: x, y, radius, the mark's width
 *   u_l       the light: 0 night, a half with the sun still down, 1 day
 *   u_rg      where the water was touched: x, y, how far out, how strong
 *   u_quiet   where the words are, and u_qk how much that counts
 *   u_open    the light opens outward and leaves clean paper (u_to)
 *   u_far     the view draws back until it is another page's sky (u_say, u_mute)
 */

import { RINGS } from './lake-size';

export const FRAG = [
  `#version 300 es`,
  `precision highp float;out vec4 o;`,
  `uniform sampler2D u_field,u_quiet;uniform vec2 u_css,u_eye,u_page;uniform float u_dpr,u_time,u_vh,u_h,u_k,u_l,u_qk,u_open,u_pulse,u_wide;uniform vec3 u_to;uniform vec4 u_far,u_say;uniform float u_mute;`,
  `uniform vec4 u_sun,u_rg[${RINGS}];`,
  `float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`,
  `float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}`,
  `const mat2 ROT=mat2(.8,.6,-.6,.8);`,
  `float fbm(vec2 p,int o){float v=0.,a=.5;for(int i=0;i<6;i++){if(i>=o)break;v+=a*noise(p);p=ROT*p*2.02+vec2(1.7,9.2);a*=.5;}return v;}`,
  `#define T u_time`,
  `const vec3 PAPER=vec3(.957,.910,.824),RED=vec3(.659,.051,.078),MARK=vec3(.835,.090,.055),DARK=vec3(.165,.051,.059),BLACK=vec3(.102,.012,.016),EMBER=vec3(.957,.545,.215),GLOW=vec3(1.,.80,.50);`,
  `float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}`,
  `float ink(float v,float w){float p=.75/u_dpr;return smoothstep(w+p,w-p,abs(v))*min(1.,w/.32);}`,
  `float lines(float ph,float h,float sp){float p=.7/(sp*u_dpr);return smoothstep(h+p,h-p,abs(fract(ph)-.5));}`,
  `vec3 F(vec2 u){vec2 q=clamp(u,.003,.997);vec3 f=textureLod(u_field,q,0.).rgb;f.r+=length(u-q);return f;}`,
  // Their mark, in the landing page's own hand
  `vec2 mark(vec2 P,vec3 m,float gap){`,
  `  vec2 u=u_eye+(P-m.xy)*vec2(1,-1)/m.z;if(max(abs(u.x-.5),abs(u.y-.5))>.5)return vec2(0.);float S=m.z;`,
  `  vec3 f=F(u);float a=f.g,p=exp(-pow((a-u_pulse)*5.5,2.)),d=f.r+(noise(u*70.+T*.05)-.5)*.0022-.0011*p;if(d>.006)return vec2(0.);float w=max(f.b*S,1.),in_=-d*S;`,
  `  float v=in_/gap,id=floor(v),wt=(.42+.62*noise(vec2(a*110.-T*1.2,id*7.3)))*mix(1.25,.8,clamp(in_/w,0.,1.))*(1.+.5*p)*max(u_k,.8);`,
  `  float ln=max(ink((fract(v)-.5)*gap,wt),ink(in_-.9,(.80+.3*p)*max(u_k,.8))),gone=max(smoothstep(.12,.3,noise(vec2(a*46.-T*.5,id*3.1+1.7))),p*.85);`,
  `  return vec2(ln*step(0.,in_+.6)*mix(1.,gone,.6),p);`,
  `}`,
  // The landing page's fire, laid on its side: 0 is paper, 1 is the dark
  `vec3 warm(float t){`,
  `  vec3 c=mix(PAPER,vec3(.985,.835,.590),smoothstep(.02,.30,t));c=mix(c,vec3(.940,.515,.225),smoothstep(.24,.47,t));`,
  `  c=mix(c,vec3(.62,.070,.070),smoothstep(.42,.64,t));return mix(c,DARK,smoothstep(.60,.90,t));`,
  `}`,
  // How much of each is left
  `float night,day;`,
  // How dark it is at a place: v is how far from where the sun comes up, in
  // screens. The light lies along the horizon first, then climbs.
  `float dusk(vec2 P,vec2 v){`,
  `  float up=abs(v.y),d=sqrt(v.x*v.x*mix(u_wide*1.7,u_wide,u_l)+up*up)+(fbm(P*vec2(.0017,.0030)/u_k+vec2(3.,T*.012),4)-.47)*mix(.13,.34,day);`,
  `  float a=min(u_l*2.,1.),reach=mix(.40,.64,a)+day*day*3.4,base=mix(.43,.25,a)*(1.-day);return clamp((base+max(d,0.)/reach)*(1.-smoothstep(.45,1.,day)*.92),0.,1.);`,
  `}`,
  `vec3 deep(vec2 P){return mix(DARK,BLACK,.7*smoothstep(.25,.8,fbm(P*.0011/u_k+7.,3)));}`,
  `vec3 ground(vec2 P,float t){vec3 c=warm(t);if(t>.86)c=mix(c,deep(P),smoothstep(.86,1.,t));return c;}`,
  `vec3 sky(vec2 P,float hush){`,
  `  vec2 v=(P-vec2(u_sun.x,u_h))/u_vh;float t=dusk(P,v),gap=17.*u_k;t=mix(t,max(t,.70),(1.-hush)*night);float d=length(P-u_sun.xy);vec3 c=ground(P,t);`,
  // The day has the landing page's own warmth round the sun
  `  float s=d/u_sun.z;c=mix(c,vec3(1.,.835,.585),clamp(.80*exp(-s*s*.30)+.28*exp(-abs(v.y)*6.),0.,.9)*day);`,
  // Its lines: they ring the sun, wander, and close as it gets darker
  `  float w=(noise(P*.0052/u_k+2.)-.5)*58.*u_k+(noise(P*.0017/u_k+9.)-.5)*120.*u_k,ph=(d+w)/gap+(noise(P*.012)-.5)*.3-T*.012;`,
  `  float h=mix(.030+.05*noise(P*.007/u_k+3.),.60,smoothstep(.12,1.0,t))*mix(1.,.62+.78*noise(P*vec2(.0046,.013)/u_k+20.),smoothstep(.05,.3,t)*(1.-smoothstep(.72,.95,t)));`,
  `  float a=lines(ph,h,gap)*mix(.40*hush,1.,smoothstep(.02,.34,t));vec3 pen=mix(mix(RED,vec3(.43,.030,.050),smoothstep(.08,.42,t)),DARK,smoothstep(.45,.85,t));`,
  `  c=mix(c,pen,a*(1.-smoothstep(.84,.97,t)));`,
  `  c=mix(c,vec3(.40,.070,.075),lines(ph,.035+.055*noise(P*.006/u_k),gap)*.62*hush*smoothstep(.80,.96,t));`,
  // The sun. It is their mark, full of light
  `  float R=u_sun.z*1.09,rim=(d-R)*u_dpr;c+=EMBER*exp(-max(d-R,0.)/(R*.42))*mix(.42,.10,day)*(1.-day*.6);`,
  `  vec3 disc=mix(mix(vec3(1.,.80,.50),vec3(1.,.70,.36),smoothstep(.2,1.,d/R)),mix(vec3(1.,.955,.85),vec3(1.,.885,.68),smoothstep(.55,1.,d/R)),day);`,
  `  c=mix(c,disc,(1.-smoothstep(-.8,.8,rim)));vec2 m=mark(P,vec3(u_sun.x+(u_eye.x-.5)*u_sun.w,u_sun.y-(u_eye.y-.5)*u_sun.w,u_sun.w),2.7*max(u_k,.8));`,
  `  return mix(c,mix(RED,vec3(.90,.27,.10),.5*m.y*day),m.x*.92*(1.-smoothstep(-1.,1.,rim-6.)));`,
  `}`,
  `vec3 water(vec2 P,float hush){`,
  `  float d0=P.y-u_h,d=d0,s0=4.2*u_k,s1=36.*u_k,L=430.*u_k,wake=0.,crest=0.,face=0.;`,
  // Rings: x, y, how far out, how strong. Below zero it is closing in, not
  // opening
  `  for(int i=0;i<${RINGS};i++){vec4 g=u_rg[i];if(g.w==0.)continue;vec2 q=(P-g.xy)*vec2(1.,2.3);float l=length(q),str=abs(g.w),w=(11.+g.z*.052)*u_k,e=(l-g.z)/w;if(abs(e)>4.5)continue;`,
  `    float br=.35+.65*smoothstep(.22,.62,noise(q/max(length(q),.001)*4.+vec2(g.x*.01+float(i)*11.,g.z*.006+float(i)*13.)));`,
  `    wake+=str*exp(-e*e*.35)*sin(e*2.1)*.95;`,
  `    float c1=ink(l-g.z,(.7+1.3*str)*u_k),c2=ink(l-g.z+w*1.15,.8*u_k)*.65,c3=ink(l-g.z+w*2.5,.6*u_k)*.38;crest=max(crest,max(c1,max(c2,c3))*br*str);face=max(face,exp(-e*e*.12)*str);}`,
  `  float sp=s1-(s1-s0)*exp(-d/L),v=(L/s1)*log((s1*exp(d/L)-(s1-s0))/s0),far=exp(-d/(520.*u_k)),st=mix(1.,2.3,far);`,
  `  v+=(noise(vec2(P.x*.0031*st/u_k+T*.030,v*.17-T*.07))-.5)*2.6*smoothstep(0.,40.*u_k,d)+(noise(vec2(P.x*.0105*st/u_k-T*.07,v*.45+T*.04))-.5)*.8+wake*mix(1.,.45,far);`,
  `  float id=floor(v),h=hash(vec2(id,1.)),n=noise(vec2(P.x*.0040*st/u_k+h*50.+T*(.04+.06*h),id*1.3));`,
  // It holds the sky upside down, and goes dark sooner
  `  vec2 up=vec2(P.x-u_sun.x,d*mix(2.3,1.2,day))/u_vh;float t=clamp(dusk(vec2(P.x,u_h-d*1.4),up)+.15*(1.-day)+(n-.5)*.10*(1.-day),0.,1.);t=mix(t,max(t,.76),(1.-hush)*night);vec3 c=ground(P,t);`,
  // The way the light comes across to you. It gets longer as you go on
  `  float a=min(u_l*2.,1.),x=(P.x-u_sun.x)/(u_sun.z*(.55+d/(u_vh*.60))),len=mix(mix(.13,.80,a),1.25,day),path=exp(-x*x)*exp(-d/(u_vh*len));`,
  `  c=mix(c,mix(vec3(.60,.17,.085),vec3(1.,.855,.63),day),path*mix(.66*mix(.55,1.,hush),.62,day));`,
  `  float spark=smoothstep(.40,.62,noise(vec2(P.x*.021/u_k+h*31.,id*2.3-T*.30))),lit=smoothstep(.16,.42,lum(c)),sw=smoothstep(.34,.86,n);`,
  `  float ln=lines(v,.30*mix(.34,1.,max(far,path*.8))*sw*(1.+.8*path),sp);`,
  // By night the strokes are the red of the coals, and ember where the light
  // is. By day they are the landing page's
  `  vec3 coal=mix(vec3(.47,.085,.082),mix(EMBER,GLOW,.6),clamp(path*1.7*spark+.9*exp(-d/(26.*u_k))*exp(-up.x*up.x*3.),0.,1.));`,
  `  float al=mix(mix(.62,1.,clamp(path*2.,0.,1.)),mix(.38,.86,max(far,path)),day)*mix(.16,1.,hush);`,
  `  c=mix(c,mix(coal,mix(RED,MARK,path),max(lit,day)),ln*al*mix(1.,1.-path*spark*.92,day));`,
  // The sun's own reflection, broken up by the strokes
  `  { vec2 M=vec2(P.x+(noise(vec2(P.x*.01,v*1.1-T*.2))-.5)*34.*u_k*smoothstep(0.,60.*u_k,d),u_h-d);float r=length(M-u_sun.xy)/(u_sun.z*1.09);c=mix(c,mix(GLOW,vec3(1.,.95,.84),day),(1.-smoothstep(.95,1.03,r))*smoothstep(.30,.60,noise(vec2(P.x*.013/u_k+h*9.,v*.9)))*exp(-d/(u_vh*.16))*mix(.95,.7,day)*mix(.06,1.,hush)); }`,
  // And the ring itself, which carries the light with it
  `  vec3 rc=mix(mix(vec3(.86,.30,.17),GLOW,clamp(path*2.2+.38,0.,1.)),RED,max(lit*.8,day));`,
  `  c=mix(c,rc,min(crest*mix(.34,1.,hush)*mix(.75,1.,far),1.));c+=EMBER*face*.10*(1.-day)*mix(.3,1.,hush);`,
  `  return c;`,
  `}`,
  `void main(){`,
  `  vec2 P=vec2(gl_FragCoord.x/u_dpr,u_css.y-gl_FragCoord.y/u_dpr);float q=smoothstep(.05,.6,textureLod(u_quiet,P/u_page,0.).r)*u_qk,hush=1.-q;{vec2 b=abs(P-u_say.xy-u_say.zw*.5)-u_say.zw*.5;hush*=mix(1.,smoothstep(8.,92.,length(max(b,0.))),u_mute);}day=smoothstep(.5,1.,u_l);night=1.-day;vec3 c;`,
  `  if(P.y<u_h)c=sky(P,hush);else c=water(P,hush);`,
  // The horizon: one drawn line
  `  c=mix(c,mix(mix(vec3(.62,.12,.10),GLOW,exp(-pow((P.x-u_sun.x)/(u_sun.z*2.6),2.))),RED,day),ink(P.y-u_h+(noise(vec2(P.x*.02,1.))-.5)*1.6,(.5+.7*noise(vec2(P.x*.011,4.)))*u_k)*.9);`,
  `  c*=1.+(noise(P*.6)-.5)*mix(.05,.012,day)+(fbm(P*.0017,3)-.45)*.034*day;`,
  // Going on: the light opens outward and leaves clean paper, with the mark on
  // it
  `  if(u_open>0.){float D=length(u_css),r=length(P-u_sun.xy)+(noise(P*.006/u_k)-.5)*70.*u_k,f=u_open*D*1.15,in_=smoothstep(8.,-40.*u_k,r-f);float on=smoothstep(.50,.96,u_open);c=mix(c,mix(PAPER,u_to,on)*(1.+((fbm(P*.0017,3)-.45)*.034+(noise(P*.6)-.5)*.012)*(1.-on)),in_);`,
  `    for(int i=0;i<4;i++){float z=float(i);c=mix(c,RED,ink(r-f+z*(13.+9.*z)*u_k,(1.5-.3*z)*u_k)*smoothstep(.2,.5,noise((P-u_sun.xy)/max(length(P-u_sun.xy),.001)*5.+vec2(z*13.,z*17.+f*.004)))*(1.-.2*z)*(1.-smoothstep(.6,1.,u_open)));}`,
  `    vec2 m=mark(P,vec3(u_sun.x+(u_eye.x-.5)*u_sun.w,u_sun.y-(u_eye.y-.5)*u_sun.w,u_sun.w),2.7*max(u_k,.8));c=mix(c,RED,m.x*in_*(1.-smoothstep(.42,.90,u_open)));}`,
  `  /* going in: the view draws back until this is the sky at the top of For you, and the rest is its clean paper.`,
  `     u_far: where that sky starts from the left, how deep its water is, whether it is dark there, how far along we are */`,
  `  if(u_far.w>0.){float e=u_far.w,below=P.y<u_h?1.:1.-smoothstep(.15,1.,(P.y-u_h)/mix(u_css.y,u_far.y,e)+(noise(P*.006)-.5)*.35),side=smoothstep(-30.,6.,P.x-mix(-40.,u_far.x,e)),`,
  `      near=exp(-max(length(P-u_sun.xy)-u_sun.z*1.09,0.)/(u_sun.z*1.2));c*=mix(vec3(1.),vec3(.97,.60,.36),u_far.z*smoothstep(0.,.5,e));c=mix(c,u_to,(1.-below*side*mix(1.,near,u_far.z))*smoothstep(0.,.35,e));}`,
  `  c+=(hash(gl_FragCoord.xy+fract(T*7.13)*61.)-.5)*.014;o=vec4(clamp(c,0.,1.),1.);`,
  `}`,
].join(`\n`);
