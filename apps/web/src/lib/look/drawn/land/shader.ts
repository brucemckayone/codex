/**
 * The land, in red and cream: one hand draws all of it, a red line on
 * parchment, like an old engraving that moves. In bone it is grain, in the
 * heat it closes up, in the earth it is root, then ripple, then hill and leaf,
 * and at the end it bows over someone. Only these colours exist here, and
 * ember is only ever light.
 *
 * PORTED AS IT WAS from the prototype (`front/elements/shader.js`), which was
 * tuned with the owner over many rounds: a number changed here changes the
 * picture they approved. One line a string, so that what explains a line
 * stands above it and is not sent with it.
 */

/** Pictures it can print into the page at once. */
export const WINS = 7;

export const FRAG = [
  `#version 300 es`,
  `precision highp float; precision highp sampler2DArray;`,
  `out vec4 o;`,
  `uniform sampler2D u_field,u_film,u_net,u_quiet,u_fig,u_thr,u_end,u_word,u_land,u_nma,u_nmb; uniform sampler2DArray u_pics;`,
  `uniform vec2 u_css,u_eye,u_ptr,u_page; uniform float u_dpr,u_top,u_time,u_vh,u_scroll,u_k,u_front,u_pulse,u_ring,u_wave,u_see,u_draw,u_lit,u_run,u_filmA,u_inh,u_beat;`,
  `uniform vec4 u_tr[5],u_mk,u_nb,u_ln,u_fb,u_per,u_sun; uniform vec3 u_snd; uniform vec4 u_th; uniform vec2 u_heat,u_dawn,u_wat; uniform vec4 u_fall,u_eb,u_wb; uniform float u_fed,u_down; uniform vec4 u_sk,u_lb; uniform float u_eve; uniform vec4 u_nm; uniform vec2 u_lamp; uniform vec4 u_btn,u_hit;`,
  `uniform vec4 u_win[${WINS}],u_wi[${WINS}];`,
  `float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`,
  `vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}`,
  `float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}`,
  `const mat2 ROT=mat2(.8,.6,-.6,.8);`,
  `float fbm(vec2 p,int o){float v=0.,a=.5;for(int i=0;i<6;i++){if(i>=o)break;v+=a*noise(p);p=ROT*p*2.02+vec2(1.7,9.2);a*=.5;}return v;}`,
  `float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}`,
  `#define T u_time`,
  `const vec3 PAPER=vec3(.957,.910,.824),RED=vec3(.659,.051,.078),MARK=vec3(.835,.090,.055),DARK=vec3(.165,.051,.059),BLACK=vec3(.102,.012,.016),EMBER=vec3(.957,.545,.215),GLOW=vec3(1.,.80,.50);`,
  `float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}`,
  // The one thread. At any height: where it is, its half width, how far it
  // has come, how it leans.
  `vec4 thr(float y){float f=clamp((y-u_th.x)/u_th.z,0.,u_th.w-1.01);int i=int(f);return mix(texelFetch(u_thr,ivec2(i%1024,i/1024),0),texelFetch(u_thr,ivec2((i+1)%1024,(i+1)/1024),0),fract(f));}`,
  // here: the thread, and how far this point is from the middle of it
  `vec4 TH;float TD;`,
  `vec2 drag(vec2 P){vec2 d=vec2(0);for(int i=0;i<5;i++){vec2 v=P-u_tr[i].xy;d+=u_tr[i].zw*exp(-dot(v,v)/(9500.*u_k));}return d;}`,
  // A drawn line: v is how far from it in pixels, w its half width.
  `float ink(float v,float w){float p=.75/u_dpr;return smoothstep(w+p,w-p,abs(v))*min(1.,w/(.32));}`,
  // One line for every whole step of ph, sp pixels apart; h is its half width
  // as a share of the step: at .5 they touch and there is no paper left.
  `float lines(float ph,float h,float sp){float p=.7/(sp*u_dpr);return smoothstep(h+p,h-p,abs(fract(ph)-.5));}`,
  `vec2 quiet(vec2 P){return textureLod(u_quiet,P/u_page,0.).rg;}`,
  `vec4 net(vec2 P){vec2 u=vec2(P.x/u_css.x,(P.y-u_nb.x)/u_nb.y);if(u.y<0.||u.y>1.)return vec4(80.,0.,.5,0.);vec4 n=textureLod(u_net,u,0.);return vec4(n.r*64.,n.g,n.b*64.,n.a);}`,
  `vec3 paper(vec2 P){return PAPER*(1.+(fbm(P*.0017,3)-.45)*.034+(noise(P*.6)-.5)*.012);}`,
  // ── the mark: theirs, in its own red ──
  `vec3 F(vec2 u){vec2 q=clamp(u,.003,.997);vec3 f=textureLod(u_field,q,0.).rgb;f.r+=length(u-q);return f;}`,
  // The hand that draws the mark, and everything that grows from it. in_: how
  // far inside a stroke this is, w its half width, along: how far
  // along it, all in pixels. A stroke is a doubled, broken, uneven line; as
  // it gets thin the two sides meet and it is one line, then a hair.
  `float hand(float in_,float w,float along,float gap,float p){`,
  `  float k=max(u_k,.8),v=in_/gap,id=floor(v),wt=(.42+.62*noise(vec2(along*.020-T*2.2,id*7.3)))*mix(1.25,.8,clamp(in_/max(w,1.),0.,1.))*(1.+.5*p)*k;`,
  `  float two=max(ink((fract(v)-.5)*gap,wt),ink(in_-.9,(.80+.3*p)*k)),gone=max(smoothstep(.12,.3,noise(vec2(along*.0084-T*.9,id*3.1+1.7))),p*.85);two*=step(0.,in_+.6)*mix(1.,gone,.7);`,
  `  float c=w-in_,one=ink(c,clamp(w*.62,.26,1.15)*(.62+.62*noise(vec2(along*.026,3.)))*k)*mix(1.,smoothstep(.10,.30,noise(vec2(along*.011-T*.25,9.))),.6);`,
  `  return mix(one,two,smoothstep(1.9*k,3.3*k,w));`,
  `}`,
  // front above 0: written from the eye outward. Below 0: from the end of its
  // line inward. x the line, y the breath.
  `vec2 mark(vec2 P,vec3 m,float front,float gap){`,
  `  vec2 u=u_eye+(P-m.xy)*vec2(1,-1)/m.z;if(max(abs(u.x-.5),abs(u.y-.5))>.5)return vec2(0.);float S=m.z;`,
  `  vec3 f=F(u);float a=f.g,p=exp(-pow((a-u_pulse)*5.5,2.)),d=f.r+(noise(u*70.+T*.05)-.5)*.0022-.0011*p;if(d>.006)return vec2(0.);`,
  `  float g=(front>0.?a:1.12-a)+noise(vec2(floor(-d*S/gap)*3.,1.))*.012,fr=abs(front);return vec2(hand(-d*S,max(f.b*S,1.),a*5500.,gap,p)*smoothstep(fr+.002,fr-.03,g),p);`,
  `}`,
  `vec3 inkOf(float p){return mix(RED,vec3(.90,.27,.10),.62*p);}`,
  // ── the grain, flowing round it ──
  `float grain(vec2 P,out float f){`,
  `  float S=u_mk.z;vec2 v0=(P-u_mk.xy)/S;P+=(vec2(noise(P*.0052/u_k),noise(P*.0052/u_k+9.))-.5)*62.*u_k*smoothstep(.36,1.,length(v0));`,
  `  vec2 u=u_eye+(P-u_mk.xy)*vec2(1,-1)/S,v=u-.5;float k=smoothstep(.36,.47,max(abs(v.x),abs(v.y)));f=mix(F(u).r,length(v)-.345,k);`,
  `  return f*S/(17.*u_k)+(noise(P*.012)-.5)*.3;`,
  `}`,
  // How much of a root is here yet. It comes up along its whole length,
  // softly, some of it sooner and some later, and has no tip.
  `float shown(vec2 P,vec4 n){return smoothstep(0.,1.,(u_see-P.y)/(u_vh*.50)-n.a*1.05-.22*(noise(vec2(n.g*7.,n.a*40.))-.5));}`,
  // ── the name ── Pressed deep into the paper, as old type is. The paper
  // swells a little round each letter; inside, the wall nearest the lamp
  // throws a shadow and the far one catches the light. The lamp is wherever
  // the pointer is, and follows it slowly.
  `vec2 nameAt(vec2 P){vec2 u=(P-u_nm.xy)/u_nm.zw;return min(u.x,u.y)<=0.||max(u.x,u.y)>=1.?vec2(0.):textureLod(u_nmb,u,0.).rg;}`,
  `float type_(vec2 P){vec2 u=(P-u_nm.xy)/u_nm.zw;return min(u.x,u.y)<=0.||max(u.x,u.y)>=1.?0.:textureLod(u_nma,u,0.).a;}`,
  `vec3 pressed(vec2 P,vec3 col){`,
  `  vec2 to=u_lamp-P;float far=length(to),near=exp(-far*far/(330.*330.*u_k*u_k));vec2 l=to/max(far,1.);`,
  // the lamp's own warmth on the paper
  `  col=mix(col,vec3(1.,.885,.700),.20*near*smoothstep(u_nm.y+u_nm.w+190.*u_k,u_nm.y+u_nm.w*.6,P.y));`,
  `  if(P.y<u_nm.y||P.y>u_nm.y+u_nm.w)return col;`,
  `  float a=type_(P),e=2.,z=clamp((u_nm.w-92.*u_k)/215.,.34,1.3);vec2 B=nameAt(P),g=vec2(nameAt(P+vec2(e,0.)).g-nameAt(P-vec2(e,0.)).g,nameAt(P+vec2(0.,e)).g-nameAt(P-vec2(0.,e)).g)/(2.*e);`,
  `  float tilt=mix(.62,1.,smoothstep(20.*u_k,420.*u_k,far)),swell=clamp(-dot(g,l)*7.5*z,-1.,1.)*tilt;`,
  // the paper round it, raised
  `  col=mix(col,swell>0.?vec3(1.,.985,.93):vec3(.80,.66,.52),abs(swell)*(swell>0.?.80:.50)*(1.-a));`,
  `  float lip=type_(P+l*2.1*z)*(1.-a),lee=type_(P-l*2.1*z)*(1.-a);col=mix(col,vec3(1.,.995,.965),lip*.95);col=mix(col,vec3(.66,.44,.34),lee*.42);`,
  `  if(a>0.){float s=0.;for(int i=1;i<=6;i++)s+=1.-type_(P+l*float(i)*2.5*z*tilt);s/=6.;float edge=1.-type_(P-l*1.9*z),deep=smoothstep(.0,.85,s);`,
  `    vec3 ink_=RED*(1.+(noise(P*.35)-.5)*.07+(fbm(P*.03/u_k,3)-.47)*.10);ink_=mix(ink_,vec3(.275,.008,.030),deep*.88);ink_=mix(ink_,vec3(.735,.085,.085),(1.-deep)*smoothstep(.55,1.,B.r)*near*.55);ink_=mix(ink_,vec3(.965,.470,.350),edge*.80*tilt);`,
  `    col=mix(col,ink_,a);}`,
  `  return col;`,
  `}`,
  // ── fire ── There is no flame. It is a warmth in the paper, and the lines
  // close over it until only the dark is left.
  `float heat(vec2 P){return clamp((P.y-u_heat.x+(fbm(P*vec2(.0019,.0026)/u_k+3.,4)-.47)*330.*u_k)/(u_heat.y-u_heat.x),0.,1.);}`,
  `vec3 warm(float t){`,
  `  vec3 c=mix(PAPER,vec3(.985,.835,.590),smoothstep(.02,.30,t));c=mix(c,vec3(.940,.515,.225),smoothstep(.24,.47,t));`,
  `  c=mix(c,vec3(.62,.070,.070),smoothstep(.42,.64,t));return mix(c,DARK,smoothstep(.60,.90,t));`,
  `}`,
  `vec3 dark(vec2 P){float f;vec3 c=mix(DARK,BLACK,.75*smoothstep(.25,.8,fbm(P*.0011/u_k+7.,3)));return c*(1.+(noise(P*.6)-.5)*.05);}`,
  `vec3 bone(vec2 P,vec2 q_,vec4 n,float hush){`,
  `  float f,ph=grain(P-drag(P)*.35,f)+nameAt(P).g*2.4,t=heat(P),tn=shown(P,n);`,
  `  float ash=noise(P*.0032/u_k+vec2(T*.05,-T*.09)),near=exp(-max(n.r,0.)/(13.*u_k))*tn*tn*.6*smoothstep(1.0*u_k,3.*u_k,n.b);`,
  `  float run=exp(-pow((n.g-u_run)*2.4,2.)),by=smoothstep(-.35,.3,(P.y-u_heat.x)/(u_heat.y-u_heat.x)),g=near*max(run,by*(.55+.45*ash));`,
  `  vec3 c=t>0.?warm(clamp(t+(ash-.5)*.10*smoothstep(0.,.2,t),0.,1.)):PAPER;c*=paper(P)/PAPER;`,
  `  c=mix(c,mix(vec3(.99,.79,.50),EMBER,g*.8),g*.8*(1.-smoothstep(.55,.8,t)));c+=EMBER*g*.55*smoothstep(.5,.85,t);`,
  `  float wave=exp(-pow((f-u_wave)*3.6,2.)),h=.028+.05*noise(P*.007/u_k+3.)+.05*wave;h=mix(h,.58,smoothstep(.12,1.02,t))*mix(1.,.62+.78*noise(P*vec2(.0046,.013)/u_k+20.),smoothstep(.05,.3,t)*(1.-smoothstep(.72,.95,t)))+g*.13*(1.-t);`,
  `  float a=lines(ph,h,17.*u_k)*smoothstep(.002,.006,f)*smoothstep(u_ring,u_ring-.06,f);`,
  `  a*=mix(.40+.3*wave+.5*g,1.,smoothstep(0.,.34,t))*mix(hush*(1.-.45*smoothstep(.05,.6,q_.g)),1.,smoothstep(.2,.6,t));`,
  `  if(P.y<u_mk.y+u_mk.z*.5){vec2 k=mark(P-drag(P)*.25,u_mk.xyz,u_front,3.5*max(u_k,.8));c=mix(c,inkOf(k.y),k.x*.95);}`,
  `  return mix(c,mix(mix(RED,vec3(.43,.030,.050),smoothstep(.08,.42,t)),DARK,smoothstep(.45,.85,t)),min(a,1.));`,
  `}`,
  `vec3 earth(vec2 P,vec4 n,float hush){`,
  `  float f,ph=grain(P,f),down=(P.y-u_heat.y)/u_vh;vec3 c=dark(P);c=mix(c,vec3(.36,.065,.07),lines(ph,.035+.05*noise(P*.006/u_k),17.*u_k)*.55*hush);`,
  `  float gl=exp(-max(n.r,0.)/(13.*u_k))*shown(P,n)*shown(P,n)*smoothstep(1.0*u_k,3.4*u_k,n.b)*(.8*exp(-max(down,0.)*1.7)*(.35+.65*noise(P*.004/u_k-vec2(0.,T*.14)))+.16*exp(-pow((n.g-u_run)*2.,2.)));`,
  `  return c+EMBER*gl*.26*(.35+.65*hush);`,
  `}`,
  // ── the roots ── drawn by the same hand as the mark. Red on the pale
  // ground, cream on the dark.
  `vec3 rootsOn(vec2 P,vec4 n,vec3 under,float hush,float day){`,
  `  if(n.r>2.5||n.r<-60.)return under;float s=shown(P,n);if(s<=.01)return under;float r=n.b,c=max(n.r+r,0.),run=exp(-pow((n.g-u_run)*2.8,2.));`,
  `  float w=r*mix(.35,1.,s)+(noise(P*.19/max(u_k,.8))-.5)*.9*smoothstep(2.,5.,r),a=hand(w-c,w,n.g*1000./u_k,3.5*max(u_k,.8),.6*run);`,
  `  vec3 pen=mix(mix(vec3(.93,.80,.68),PAPER,.6)*mix(.80,1.05,smoothstep(.6,2.6,r)),inkOf(run*.7),day);return mix(under,pen,a*smoothstep(0.,.55,s)*mix(.90,.96,day)*mix(.55,1.,hush));`,
  `}`,
  // ── the river ── Lines that run the way the water runs: long strokes that
  // swell and thin as they travel, closer at the sides, open in the
  // middle, with the light sliding along them. It has no outline. The last of
  // it is a veil.
  `vec3 thread(vec2 P,vec3 col,float seen){`,
  `  if(P.y<u_th.x||P.y>u_th.y+30.*u_k||seen<=0.)return col;float W=TH.y,a=abs(TD),edge=a/max(W,1.);if(edge>1.5)return col;float s=TH.z/u_k,x=TD/u_k,w=W/u_k,fall=smoothstep(u_ln.z-u_vh*.30,u_ln.z-u_vh*.02,P.y),born=smoothstep(u_th.x,u_th.x+90.*u_k,P.y),rim=edge+(noise(vec2(s*.012,step(0.,TD)*7.))-.5)*.34+fall*(noise(vec2(x*.05,s*.004-T*.10))-.42)*.75;`,
  `  float body=smoothstep(1.12,.70,rim)*born*(1.-smoothstep(u_th.y-u_per.z*.42,u_th.y-u_per.z*.04,P.y))*mix(1.,.65,fall);col=mix(col,mix(vec3(.985,.942,.862),vec3(1.,.972,.915),smoothstep(.8,.1,edge)),body*.96*seen);`,
  `  float slide=exp(-pow((fract(s*.00085-T*.052)-.5)*5.5,2.)),mid=exp(-pow((TD+W*.15*sin(s*.004))/(W*.42),2.));col=mix(col,vec3(1.,.865,.635),mid*(.24+.62*slide)*body*seen);`,
  `  float gp=mix(5.0,8.2,smoothstep(16.,60.,w)),v=x/gp+(noise(vec2(s*.0062-T*.24,x*.020))-.5)*2.7+(noise(vec2(s*.021-T*.62,x*.05))-.5)*.75,id=floor(v),h=hash(vec2(id,3.)),n=noise(vec2(s*.0066-T*.62+h*50.,id*1.3)),spark=smoothstep(.40,.62,noise(vec2(s*.030-T*1.1+h*31.,id*2.3)));`,
  `  float st=lines(v,mix(.055,.30,smoothstep(.34,.84,n))*mix(.72,1.1,smoothstep(.2,.9,edge)),gp*u_k)*mix(smoothstep(.30,.52,n),1.,.35*smoothstep(.5,.95,edge))*smoothstep(1.10,.80,rim)*(1.-mid*mix(.25,.9,slide)*spark);`,
  `  float veil=1.-smoothstep(u_th.y-u_per.z*.38,u_th.y-u_per.z*.02,P.y);return mix(col,mix(RED,vec3(.86,.20,.09),mid*slide),st*born*.90*seen*mix(1.,.72,fall)*veil);`,
  `}`,
  // ── and up into the light ── The dark lets go in long fine hairs, as a
  // root ball does, and the light comes up between them.
  `float rising(vec2 P){float x=P.x/u_k;return (P.y-u_dawn.x-(fbm(vec2(x*.0030,P.y*.0009/u_k+4.),4)-.45)*330.*u_k)/(u_dawn.y-u_dawn.x);}`,
  `float hairs(vec2 P,float t){`,
  `  if(t<0.)return 1.;float gap=5.4*u_k,go=smoothstep(0.,.9,t),x=P.x+((noise(vec2(P.x*.0052,P.y*.0040)/u_k)-.5)*(40.+90.*go)+(noise(vec2(P.x*.017,P.y*.011)/u_k+5.)-.5)*(8.+16.*go))*u_k,v=x/gap,id=floor(v),h=hash(vec2(id,2.)),len=.30+.62*pow(h,2.6)+.16*noise(vec2(id*.21,3.));`,
  `  float w=.60*(1.-smoothstep(-.05,1.,t/len))*mix(1.,.45+.45*hash(vec2(id,7.)),smoothstep(.05,.25,t));return max(1.-smoothstep(.0,.10,t),lines(v,w,gap)*step(t,len));`,
  `}`,
  // ── the evening ── Rings of light go out from the sun through the whole
  // sky, close and warm near it, hairlines by the time they reach you.
  // u_sk: how far the sun has gone down, whether things move at their own
  // pace, and where the roots begin and end their stretch with it.
  // The colours of the evening, from far off (0) to beside the sun (1), as it
  // goes down: cream and gold, then peach and rose, then deep pink
  // and red with a breath of violet at the very top. They lie in soft bands,
  // between the lines.
  `vec3 three(vec3 a,vec3 b,vec3 c,float e){return e<.5?mix(a,b,smoothstep(0.,1.,e*2.)):mix(b,c,smoothstep(0.,1.,e*2.-1.));}`,
  `vec3 dusk(float g,float e){`,
  `  g=clamp(g,0.,1.);g=mix(g,(floor(g*8.)+smoothstep(.18,.82,fract(g*8.)))/8.,.7);`,
  `  vec3 a=three(PAPER,vec3(.968,.822,.752),vec3(.735,.475,.590),e),b=three(vec3(.980,.892,.735),vec3(.985,.735,.610),vec3(.905,.455,.530),e),c=three(vec3(.990,.800,.520),vec3(.965,.560,.435),vec3(.875,.265,.305),e),d=three(vec3(.985,.700,.360),vec3(.965,.500,.270),vec3(.955,.410,.215),e);`,
  `  return g<.34?mix(a,b,g/.34):g<.68?mix(b,c,(g-.34)/.34):mix(c,d,(g-.68)/.32);`,
  `}`,
  `float pace(float rate){return (u_scroll+u_vh*.62-u_wat.x)*rate*u_sk.y;}`,
  `vec3 evening(vec2 P,float hush){`,
  `  float lit=mix(.30,1.,u_lit),up=(u_wat.x-P.y)/u_vh;vec2 v=(P-u_sun.xy)/u_vh;float d=length(P-u_sun.xy),bend=0.;vec4 cl=vec4(0.);`,
  // clouds: long, soft, strands that part in the middle and meet again at the
  // ends, lit from below
  `  for(int i=0;i<7;i++){`,
  `    vec4 c=i==0?vec4(-.37,.155,.27,.034):i==1?vec4(.40,.225,.25,.044):i==2?vec4(.47,.075,.21,.016):i==3?vec4(-.43,.44,.27,.036):i==4?vec4(.45,.56,.28,.050):i==5?vec4(-.33,.76,.28,.050):vec4(.14,.93,.24,.036);float z=float(i),ph_=step(u_css.x,700.),wx=mix(u_css.x,u_vh*.86,ph_);`,
  `    vec2 q=(P-vec2(u_sun.x+c.x*u_css.x*mix(1.,1.75,ph_),u_wat.x-c.y*u_vh+pace(.04+c.y*.34)))/vec2(c.z*wx,c.w*u_vh);if(abs(q.x)>1.7||abs(q.y)>4.)continue;`,
  `    float puff=fbm(vec2(P.x*.0060,P.y*.006)/u_k+z*7.3,4)-.47,e=q.x*q.x+q.y*q.y*(q.y>0.?2.6:.50)+puff*mix(1.9,.8,smoothstep(-.3,.4,q.y));bend+=exp(-(q.x*q.x+q.y*q.y*.5)*.8)*mix(.9,-.7,smoothstep(-1.2,1.2,q.y));`,
  `    float cov=smoothstep(1.02,.48,e)*smoothstep(.16,.42,noise(vec2(P.x*.0042,P.y*.05)/u_k+z*5.)+1.1*(1.-smoothstep(.35,1.05,abs(q.x))));if(cov<=0.||cl.a>.98)continue;float low=smoothstep(-1.1,.62,q.y+.25*(noise(P*.012/u_k)-.5)),sp=9.*u_k,ph=q.y*c.w*u_vh/(sp*sqrt(max(1.-q.x*q.x*.72,.16)))+(fbm(P*vec2(.0042,.008)/u_k+z*3.,3)-.47)*3.2;`,
  `    vec3 body=mix(mix(vec3(.996,.950,.860),three(vec3(.996,.950,.860),vec3(.996,.900,.830),vec3(.975,.760,.745),u_eve),lit),three(vec3(.990,.850,.620),vec3(.985,.690,.520),vec3(.945,.480,.480),u_eve),smoothstep(.15,.62,low)*lit);body=mix(body,three(vec3(.965,.600,.300),vec3(.945,.420,.270),vec3(.800,.190,.250),u_eve),smoothstep(.55,1.,low)*.84*lit);`,
  `    float ln=lines(ph,mix(.05,.33,low*low)*mix(.35,1.35,smoothstep(.2,.8,noise(P*vec2(.0055,.03)/u_k+z*3.))),sp);body=mix(body,mix(RED,vec3(.70,.085,.10),low),ln*mix(.50,.86,low)*smoothstep(0.,.5,cov)*hush);`,
  `    cl+=(1.-cl.a)*vec4(body,1.)*cov*mix(.93,.55,1.-hush);}`,
  `  float t=lit*(.47*exp(-(v.x*v.x*.85+v.y*v.y*1.9)*2.1)+.17*exp(-up*2.4)+.10*(fbm(P*vec2(.0011,.0030)/u_k+3.,3)-.46))*mix(.72,1.,u_eve);t=clamp(t*mix(.62,1.,hush),0.,.52);`,
  `  float g=.66*exp(-(v.x*v.x*.60+v.y*v.y*1.5)*1.9)+.50*exp(-max(up,0.)*2.5)+.13*(fbm(P*vec2(.0013,.0036)/u_k+3.,3)-.46);vec3 col=mix(PAPER,dusk(g*mix(.6,1.,hush),u_eve),mix(.34,1.,u_lit))*paper(P)/PAPER;`,
  `  float gap=15.*u_k,w=(noise(P*.0052/u_k+2.)-.5)*46.*u_k+(noise(P*.0017/u_k+9.)-.5)*90.*u_k,s=smoothstep(.07,.46,t),ph=(d+w*smoothstep(u_sun.z,u_sun.z*3.,d))/gap+bend+(noise(P*.012)-.5)*.3;`,
  `  float h=mix(.030+.05*noise(P*.007/u_k+3.),.32,s)*mix(1.,.55+.9*noise(P*vec2(.0046,.010)/u_k+20.),smoothstep(.02,.3,s));`,
  `  col=mix(col,mix(RED,three(vec3(.80,.20,.085),vec3(.78,.13,.090),vec3(.63,.045,.110),u_eve),s),lines(ph,h,gap)*mix(.44,.90,s)*hush*mix(.55*(1.-smoothstep(.0,.5,u_draw)),1.,smoothstep(u_sun.z*1.05,u_sun.z*1.16,d)));`,
  // the sun, full of light, and the mark it was drawn as
  `  float r=d/u_sun.z;col=mix(col,three(vec3(1.,.80,.46),vec3(1.,.66,.36),vec3(1.,.52,.27),u_eve),.66*exp(-max(r-1.,0.)*3.2)*u_lit);col=mix(col,mix(vec3(1.,.965,.86),three(vec3(1.,.875,.62),vec3(1.,.835,.56),vec3(1.,.765,.47),u_eve),smoothstep(.35,1.,r)),smoothstep(1.075,1.06,r)*u_lit);`,
  `  vec2 m=mark(P,vec3(u_sun.xy,u_sun.w),-u_draw,3.0*max(u_k,.8));vec3 pen=mix(inkOf(m.y),vec3(.80,.17,.075),.55*u_lit);`,
  `  col=mix(col,pen,m.x*mix(.95,.80,u_lit));col=mix(col,cl.rgb/max(cl.a,.001),cl.a);`,
  // far ranges, faint, on the horizon either side of it
  `  if(up<.30)for(int i=0;i<2;i++){float z=float(i),X=(P.x-u_sun.x)/u_vh,ax=abs(X)/mix(1.,.62,step(u_css.x,700.)),q=P.x/u_vh*3.1+z*13.,y=up+pace(.05-.02*z)/u_vh,top=(smoothstep(.20+.07*z,.62+.12*z,ax)*mix(.200,.105,z)+(abs(fract(q*1.3)-.5)-.25)*.10*smoothstep(.20,.5,ax)+(noise(vec2(q*4.,z))-.5)*.030+(noise(vec2(q*15.,z))-.5)*.010)*mix(1.,.72,step(u_css.x,700.)),dep=(top-y)*u_vh;if(ax<.18+.06*z||dep<-1.)continue;`,
  `    float sp=(5.4+1.6*z)*u_k*(1.+max(dep,0.)/(90.*u_k)),v=log(1.+max(dep,0.)/(90.*u_k))*90./(5.4+1.6*z)+(noise(P*vec2(.012,.02)/u_k+z)-.5)*.8;vec3 f_=mix(mix(PAPER,vec3(.97,.70,.50),.55+.2*z),three(vec3(.965,.690,.450),vec3(.930,.500,.400),vec3(.800,.300,.380),u_eve)*mix(1.,.93,z),u_lit*.86);f_=mix(f_,vec3(.90,.36,.22),lines(v,.13+.05*z,sp)*mix(.50,.72,z)*smoothstep(0.,8.*u_k,dep));f_=mix(f_,RED,ink(dep-1.*u_k,.7*u_k)*mix(.45,.65,z));col=mix(col,f_,smoothstep(-.7,.7,dep)*mix(.82,.94,z)*hush);}`,
  `  return col;`,
  `}`,
  // ── water ── Long strokes that swell and thin as they travel. The sun lies
  // down across them.
  `vec3 water(vec2 P,vec3 col,float hush){`,
  `  float d=P.y-u_wat.x;if(d<0.||P.y>u_wat.y)return col;vec3 pap_=paper(P);P-=drag(P)*.7;d=max(P.y-u_wat.x,0.);float s0=4.2*u_k,s1=30.*u_k,L=430.*u_k,sp=s1-(s1-s0)*exp(-d/L),v=(L/s1)*log((s1*exp(d/L)-(s1-s0))/s0),far=exp(-d/(520.*u_k));`,
  `  if(u_snd.z>0.){vec2 w=P-u_snd.xy;float l=length(w);v+=sin(l*.05/u_k-T*5.)*exp(-l/(320.*u_k))*u_snd.z*.6;}`,
  `  float st=mix(1.,2.3,far);v+=(noise(vec2(P.x*.0031*st/u_k+T*.045,v*.17-T*.12))-.5)*2.6*smoothstep(0.,40.*u_k,d)+(noise(vec2(P.x*.0105*st/u_k-T*.12,v*.45+T*.07))-.5)*.8;`,
  `  float id=floor(v),h=hash(vec2(id,1.)),n=noise(vec2(P.x*.0040*st/u_k+h*50.+T*(.07+.10*h),id*1.3));`,
  `  float x=(P.x-u_sun.x)/(u_sun.z*(.34+d/(u_vh*.60))),path=exp(-x*x)*exp(-d/(u_vh*.95))*u_lit,a=lines(v,.30*mix(.17,1.,max(far,path*.40))*smoothstep(.34,.86,n)*(1.+.5*path),sp);`,
  `  {float up=d/u_vh,X=(P.x-u_sun.x)/u_vh,g=.58*exp(-(X*X*.6+up*up*13.)*1.9)+.46*exp(-up*6.)+(n-.5)*.14;vec3 sky=dusk(max(g,mix(.0,.36,u_eve)),u_eve);col=mix(col,sky*pap_/PAPER,u_lit*(.96*exp(-pow(max(up+.05*(n-.5),0.)*3.9,1.3)))*mix(.30,1.,hush)+.20*u_lit*(1.-smoothstep(.2,1.1,up))*mix(.25,1.,hush));}`,
  // the sun again, upside down, its rings broken by the waves
  `  {float hs=u_wat.x-u_sun.y,wv=(noise(vec2(P.x*.010/u_k,v*1.15-T*.13))-.5)*(18.+.16*d/u_k)*u_k+(noise(vec2(P.x*.03/u_k,v*2.1-T*.2))-.5)*7.*u_k;vec2 M=vec2(P.x+wv,u_wat.x-d*1.12);float rr=length(M-u_sun.xy)/u_sun.z,on=smoothstep(1.08,.98,rr)*smoothstep(.30,.52,noise(vec2(P.x*.012/u_k+h*9.,v*.9-T*.07))+.10)*u_lit*mix(.12,1.,hush);`,
  `    if(on>0.){col=mix(col,three(vec3(1.,.930,.740),vec3(1.,.880,.660),vec3(1.,.790,.560),u_eve),on*.72);vec2 m=mark(M,vec3(u_sun.xy,u_sun.w),-u_draw,3.4*max(u_k,.8));col=mix(col,vec3(.84,.22,.12),m.x*on*.50);}}`,
  // bright strokes, each riding a ripple: narrow at the horizon, wide by the
  // time they reach you, glinting slowly
  `  float gl=noise(vec2(P.x*.0150*mix(1.,1.9,far)/u_k+h*47.+T*.05,id*1.7-T*.15)),gl2=noise(vec2(P.x*.0052/u_k+h*13.,id*.9+T*.09)),on_=smoothstep(.50,.70,gl*.72+gl2*.28+path*.24)*path,sh=lines(v+.5,min(.07+.34*on_,.40),sp)*smoothstep(.02,.22,on_);`,
  `  col=mix(col,three(vec3(1.,.955,.800),vec3(1.,.900,.700),vec3(1.,.800,.600),u_eve),path*.30*mix(.4,1.,hush));col=mix(col,vec3(1.,.985,.925),sh*.96*mix(.30,1.,hush));a*=1.-min(sh+on_*.75,1.);`,
  `  vec3 pen=mix(RED,three(vec3(.80,.20,.085),vec3(.76,.12,.10),vec3(.62,.045,.115),u_eve),far*u_lit);`,
  `  return mix(col,mix(pen,MARK,path*.7),a*mix(.72,.88,max(far,path))*hush);`,
  `}`,
  // ── the land ── Two mountainsides, and nothing else. land.js has drawn one
  // outline for each: peaks against the sky, then the shore, then the
  // edge of the fall. Here it is repeated inward, close at first and opening
  // out, so the lines that round the peak run down the slope and
  // over the brow, and are the cliff. Two shoulders lie in front of each. A
  // peak only ever has sky behind it.
  `vec4 landAt(vec2 P){vec2 u=(P-u_lb.xy)/u_lb.zw;return min(u.x,u.y)<0.||max(u.x,u.y)>1.?vec4(-99.):textureLod(u_land,u,0.);}`,
  `vec3 land(vec2 P,vec3 col,vec3 pap,float hush){`,
  `  if(P.y<u_lb.y||P.y>u_lb.y+u_lb.w)return col;vec4 D=landAt(P);if(D.r<-26.*u_k)return col;`,
  `  float rag=(noise(P*.055/u_k)-.5)*2.6*u_k+(noise(P*.19/u_k)-.5)*1.1*u_k,down=(P.y-u_wat.x)/(u_wat.y-u_wat.x),brow=u_wat.y+((noise(vec2(P.x*.0075/u_k,3.))-.5)*34.+(noise(vec2(P.x*.041/u_k,8.))-.5)*9.)*u_k,over_=P.y-brow,cliff=smoothstep(-1.5,1.5,over_),h=(P.y-u_wat.y)/(u_fall.y-u_wat.y);`,
  // where land meets water: a thin line of light lies along the shore, and
  // the water darkens a little before it
  `  if(down>0.&&down<1.){float w=-(D.r+rag);if(w>0.){float far=exp(-(P.y-u_wat.x)/(u_vh*.55)),st=noise(vec2(P.x*.007/u_k-T*.03,P.y*mix(.060,.125,far)/u_k-T*.10));col=mix(col,three(vec3(.925,.590,.400),vec3(.880,.440,.350),vec3(.780,.270,.280),u_eve),.46*exp(-w/(mix(80.,40.,far)*u_k*st*1.5))*smoothstep(.40,.62,st+.12*exp(-w/(20.*u_k)))*mix(.45,1.,u_lit)*(1.-smoothstep(.10,.55,down))*hush);col=mix(col,RED,.16*exp(-w/(9.*u_k))*smoothstep(5.*u_k,8.*u_k,w));col=mix(col,vec3(1.,.955,.83),smoothstep(5.2*u_k,3.4*u_k,w)*smoothstep(0.,1.2*u_k,w)*(.45+.55*noise(vec2(P.y*.05/u_k,2.)))*mix(.6,1.,u_lit));}}`,
  `  float foot=smoothstep(.70,1.10,h+.16*(fbm(P*vec2(.0045,.0020)/u_k,3)-.47)),eve=u_lit*(1.-smoothstep(.10,.95,down));`,
  `  for(int i=0;i<3;i++){`,
  `    float d=(i==0?D.r:i==1?D.g:D.b)+rag*(i==0?1.:.7);if(d<-1.||(i==0&&max(D.g,D.b)>3.*u_k)||(i==1&&D.b>3.*u_k))continue;float z=float(i),near=z*.5,in_=smoothstep(-.7,.7,d),next_=i==0?-D.g:i==1?-D.b:1e3,mist=exp(-max(next_,0.)/(46.*u_k))*(1.-cliff)*(1.-near);`,
  // the paper it is cut from: warm where it stands in the evening, paler as
  // you come down, close again over the brow
  `    vec3 fill=mix(pap,vec3(.955,.735,.590),mix(.30,.62,near)*mix(.55,1.,u_lit));fill=mix(fill,mix(three(vec3(.970,.690,.460),vec3(.945,.530,.420),vec3(.860,.370,.390),u_eve),three(vec3(.900,.500,.330),vec3(.840,.360,.300),vec3(.660,.200,.260),u_eve),near),eve*mix(.62,.72,near));fill=mix(fill,vec3(.86,.50,.40),cliff*(1.-foot)*mix(.34,.52,near));fill=mix(fill,pap,foot);fill=mix(fill,mix(pap,vec3(1.,.80,.62),.6*eve),mist*.62);`,
  // the side that faces the sun
  `    fill=mix(fill,vec3(1.,.88,.66),exp(-d/(26.*u_k))*mix(.75,.20,near)*(1.-cliff)*mix(.35,1.,u_lit)*step(z,.5));`,
  `    float open=mix(230.,300.,near)*u_k,gp=mix(7.6,8.6,near)*u_k,sp=gp*(1.+d/open),v=open/gp*log(1.+d/open)+(noise(P*vec2(.0070,.0034)/u_k+z*9.)-.5)*2.4*smoothstep(0.,40.*u_k,d)+(noise(P*vec2(.021,.012)/u_k+z*5.)-.5)*.75*smoothstep(0.,16.*u_k,d),id=floor(v);`,
  `    float along=noise(vec2(P.y*mix(.0085,.0062,cliff)/u_k+id*7.7,id*1.31+z)),press=mix(.6,1.35,noise(P*vec2(.0052,mix(.0030,.0011,cliff))/u_k+z*4.+2.));`,
  // the ground is light just before it drops
  `    float t=mix(.175,.095,smoothstep(0.,320.*u_k,d))*mix(1.,1.30,near)*press*mix(.55,1.5,smoothstep(.22,.80,along));t=mix(t,t*1.5+.045,cliff*(1.-smoothstep(.0,1.,h)*.45))*(1.-.62*mist);t*=mix(1.,.72,smoothstep(26.*u_k,0.,over_)*(1.-cliff)*step(0.,down));`,
  `    float a=lines(v,t,sp)*mix(smoothstep(.10,.34,along),1.,mix(.55,.45,cliff))*(1.-.35*mist);`,
  `    vec3 pen=mix(RED,DARK,mix(.10,.42,near)+.16*cliff);pen=mix(pen,RED,.7*foot);`,
  `    vec3 c=mix(fill,pen,a*mix(.86,.95,near)*(1.-foot));`,
  // its edge, drawn once
  `    c=mix(c,pen,ink(d-1.1*u_k,(.75+.5*near+.5*noise(vec2(P.y*.03/u_k,z)))*u_k)*(1.-foot));`,
  `    col=mix(col,c,in_*(1.-foot*step(u_wat.y,P.y)*smoothstep(.9,1.12,h)));`,
  `  }`,
  // the brow
  `  float gone=smoothstep(-1.,1.,D.r+rag)*(1.-foot);col=mix(col,mix(RED,DARK,.45),ink(over_,(.9+.8*noise(vec2(P.x*.02/u_k,1.)))*u_k)*gone);col=mix(col,vec3(1.,.93,.80),smoothstep(7.*u_k,0.,abs(over_+6.*u_k))*.55*gone);`,
  `  return col;`,
  `}`,
  // ── the first fall ── The lake goes over between two walls. Long fine
  // lines, a long way down, and mist where they land.
  `vec3 plunge(vec2 P,vec3 col,vec3 pap){`,
  `  float y0=u_wat.y,y1=u_fall.y,h=(P.y-y0)/(y1-y0);if(h<-.06||P.y>y1+u_vh*.34)return col;float W=u_fall.z*mix(1.,1.16,smoothstep(0.,1.,h)),x=P.x-u_sun.x,a=abs(x),rock=a-W-26.*u_k;`,
  `  if(rock<0.&&h>-.06){`,
  `    float over=smoothstep(-.06,.03,h)*(1.-smoothstep(.97,1.03,h)),mist=smoothstep(.62,1.02,h+.10*(fbm(P*.006/u_k+vec2(0.,T*.05),3)-.45)),gp=4.6*u_k,v=(x+(noise(vec2(x*.02/u_k,P.y*.0035/u_k-T*.35))-.5)*20.*u_k*smoothstep(0.,.5,h))/gp,id=floor(v),r=hash(vec2(id,8.)),n=noise(vec2(P.y*.0052/u_k-T*(1.25+.5*r)+r*40.,id*1.3)),veil=noise(vec2(x*.018/u_k,P.y*.0016/u_k-T*.2));`,
  `    col=mix(col,vec3(.995,.962,.895),over*.94);col=mix(col,vec3(1.,.885,.68),over*exp(-x*x/(W*W*.30))*(1.-smoothstep(.05,.75,h))*.75*u_lit);`,
  `    col=mix(col,mix(RED,vec3(.80,.16,.10),veil),lines(v,(.07+.30*smoothstep(.36,.82,n))*mix(.55,1.15,smoothstep(.55,1.,a/W)),gp)*over*mix(.35,1.,smoothstep(.22,.55,n+.25*veil))*(1.-mist)*.88);}`,
  `  return col;`,
  `}`,
  // mist, and the pool it falls into: rings that open and lie down
  `vec3 pool(vec2 P,vec3 col){`,
  `  float y0=u_wat.y,y1=u_fall.y,h=(P.y-y0)/(y1-y0);if(h<.4||P.y>y1+u_vh*.34)return col;`,
  `  vec2 q=(P-vec2(u_sun.x,y1))/u_k;float cloud=exp(-dot(q*vec2(.0042,.0085),q*vec2(.0042,.0085)))*smoothstep(.25,.75,fbm(P*.0055/u_k+vec2(T*.03,T*.06),4)+.28);col=mix(col,vec3(.992,.960,.895),cloud*.85*step(.5,h));`,
  `  float e=length(q*vec2(1.,2.9)),pool=smoothstep(230.,70.,e)*smoothstep(40.,110.,e)*smoothstep(.985,1.03,h+.02*noise(P*.02));if(pool>0.){float w=e/15.-T*.55+(noise(P*.013/u_k)-.5)*1.6,id=floor(w+T*.55);col=mix(col,RED,lines(w,.09+.16*smoothstep(.35,.8,noise(q/max(length(q),.001)*2.4+vec2(id*3.1,id*2.))),11.*u_k)*pool*.75);}`,
  `  return col;`,
  `}`,
  // ── the ground ── The pool's rings go on: right across the page and down
  // it, each wider and fainter, behind the words, until they are the
  // lines of the land. Where the river lies in it they bend and run beside
  // it, close together at the edge, as they do on a map where a bank
  // is steep. Here and there a stone, or reeds.
  `vec3 ground(vec2 P,vec3 col,float hush){`,
  `  float top=u_fall.y-u_vh*.24;if(P.y<top||P.y>u_ln.z+u_vh*.1)return col;`,
  `  vec2 q=(P-vec2(u_sun.x,u_fall.y))/u_k;float s=mix(3.1,1.9,smoothstep(0.,1500.,abs(q.y))),e=length(q*vec2(1.,s))+(noise(P*.0031/u_k)-.5)*mix(8.,84.,smoothstep(80.,1600.,length(q)))+(noise(P*.0085/u_k+4.)-.5)*mix(3.,20.,smoothstep(80.,1200.,length(q)));`,
  `  float A=29.,B=170.,ph=A*log(1.+max(e,0.)/B);`,
  `  float off=1e3,W=TH.y/u_k,sd=TD/u_k;if(P.y>u_th.x-20.*u_k){off=abs(sd)-W*(1.+.10*(noise(vec2(P.y*.011/u_k,step(0.,sd)*5.))-.5));float in_=smoothstep(u_th.x-10.*u_k,u_th.x+150.*u_k,P.y),w=mix(34.,62.,noise(vec2(P.y*.0026/u_k,step(0.,sd)*3.+1.))),b=6.2*exp(-max(off,0.)/w)*in_;ph+=b;}`,
  `  if(off<-9.)return col;`,
  `  ph+=(noise(P*.021/u_k)-.5)*.34;float g=length(vec2(dFdx(ph),dFdy(ph)))*u_dpr*u_k,sp=1./max(g,.006),id=floor(ph),far=smoothstep(150.,2600.,e),bank=exp(-max(off,0.)/70.);`,
  `  float puls=exp(-pow((fract(e/1500.-T*.028)-.5)*5.,2.))*(1.-far),n=noise(vec2(P.x*.0052/u_k+id*3.7,P.y*.0052/u_k+id*1.9)),wt=mix(mix(1.55,.85,far),1.25,bank)*mix(.45,1.5,smoothstep(.22,.82,n))*(1.+.55*puls);`,
  `  float foot=smoothstep(.0,1.,(P.y-top)/(u_vh*.20)+.5*(noise(P*vec2(.010,.004)/u_k)-.5)),end=1.-smoothstep(u_ln.z-u_vh*.55,u_ln.z-u_vh*.05,P.y),a=lines(ph,min(wt/sp,.32),sp*u_k)*mix(mix(.74,.34,far),.70,bank)*mix(1.,.55,smoothstep(u_ln.y,u_ln.y+u_vh*.8,P.y))*foot*end*mix(.30,1.,smoothstep(.1,1.,hush))*smoothstep(-1.,5.,off)*smoothstep(.006,.016,g);`,
  // the river lies lower: its bank is in shade on the side the light comes
  // from
  `  if(off>0.&&off<60.){float sh=exp(-off/11.)*smoothstep(u_th.x,u_th.x+160.*u_k,P.y)*end;col=mix(col,vec3(.86,.52,.42),sh*(sd<0.?.34:.12));}`,
  `  col=mix(col,mix(RED,vec3(.80,.20,.12),puls*.7),a);`,
  // stones and reeds along the edge
  `  if(off<130.){float C=240.*u_k,cy=floor(P.y/C);for(int i=-1;i<=1;i++){float c=cy+float(i);vec2 h=hash2(vec2(c,7.)),h2=hash2(vec2(c,19.));float ay=(c+.5+(h.x-.5)*.6)*C;if(ay<u_th.x+120.*u_k||ay>u_ln.y+u_vh*.3)continue;vec4 t=thr(ay);float sdn=h.y>.5?1.:-1.;vec2 base=vec2(t.x+sdn*(t.y+(12.+20.*h2.x)*u_k),ay);if(abs(P.x-base.x)>90.*u_k||quiet(base).r>.04||base.x<20.*u_k||base.x>u_css.x-20.*u_k)continue;`,
  `    if(h2.y<.62){for(int j=0;j<3;j++){float z=float(j);vec2 o_=(j==0?vec2(30.,-9.):j==1?vec2(0.,0.):vec2(45.,6.))*vec2(sdn,1.)*u_k,rr=(j==0?vec2(15.,8.5):j==1?vec2(25.,13.):vec2(9.5,5.6))*(.85+.4*h.x)*u_k,v=(P-base-o_)/rr;v.y*=v.y>0.?1.25:.92;float k=length(v)+(noise(v*1.1+z*7.+c)-.5)*.22;if(k<1.12){float lo=smoothstep(-.5,.9,v.y+.35*v.x),gp=3.6*u_k;col=mix(col,mix(vec3(.985,.945,.87),vec3(.93,.74,.62),lo*.8),smoothstep(1.04,.98,k));col=mix(col,mix(RED,DARK,.35),max(lines(k*rr.y/gp,mix(.07,.30,lo),gp)*step(k,1.),ink((k-1.)*rr.y,.9*u_k))*.86);}}}`,
  `    else for(int j=0;j<6;j++){float z=float(j),r1=hash(vec2(c,z+31.)),len=(34.+34.*r1)*u_k,y=(base.y+4.*u_k-P.y)/len;if(y<0.||y>1.)continue;float x=base.x+((z-2.5)*5.2+(r1-.5)*5.)*u_k+((z-2.5)*.09+.16*sdn)*len*y*y;col=mix(col,mix(RED,DARK,.3),ink(P.x-x,mix(1.25,.35,y)*u_k)*.85);if(r1>.6)col=mix(col,mix(RED,DARK,.3),smoothstep(1.,-1.,length((P-vec2(x,base.y+4.*u_k-len*.9))*vec2(1.,.26))-2.6*u_k)*step(.72,y)*.9);}}}`,
  `  return col;`,
  `}`,
  // One leaf: a blade, or a frond cut to the rib. x its line, y inside, z its
  // edge. The half away from the light is ruled closer.
  `vec3 leaf(vec2 q,float len,float cutk){`,
  `  float t=q.x/len;if(abs(t)>1.02)return vec3(0.,0.,9.);float y=abs(q.y),w=len*.36*pow(max(1.-t*t,0.),.75)*(1.-.38*t),gap=mix(8.,14.,cutk)*u_k,v=(q.x-y*mix(.85,1.15,cutk))/gap,tooth=abs(fract(v)-.5)*2.,low=step(0.,q.y);`,
  `  float d=y-w;if(cutk>.5)d=max(d,(tooth-.62)*gap*.42-max(0.,2.5*u_k-y)*2.);float ln=max(ink(d+.6*u_k,.55*u_k),ink(y,.9*u_k*(1.-.5*t))),gg=mix(gap*.72,gap*.36,low*(1.-cutk));`,
  `  float vv=(q.x-y*mix(.85,1.15,cutk))/gg;ln=max(ln,lines(vv,mix(.06,.10+.24*smoothstep(0.,w,y),low),gg)*step(d,-.5)*mix(1.,low*.8,cutk));return vec3(ln,smoothstep(.7,-.7,d),d);`,
  `}`,
  `vec4 leaves(vec2 P,int from,int to,vec3 pap){`,
  `  vec4 col=vec4(0.);for(int m=to-1;m>=from;m--){float z=float(m),C=(116.+78.*z+70.*step(2.5,z))*u_k;vec2 c0=floor(P/C-.5);`,
  `    for(int j=1;j>=0;j--)for(int i=1;i>=0;i--){vec2 id=c0+vec2(i,j);float row=(id.y+.5)*C;if(row<u_ln.y-C*.3||row>u_ln.z+C*.3)continue;vec2 h=hash2(id+z*17.3),g=fract(h.yx*vec2(61.7,83.3)),A=(id+.5+(h-.5)*.62)*C;float len=C*(.5+.16*g.y);vec2 q=P-A;if(dot(q,q)>len*len*1.06)continue;`,
  `      vec4 t=thr(A.y);float off=abs(A.x-t.x),far=off-t.y,full=smoothstep(u_ln.y,u_ln.y+u_vh*.75,A.y),end=smoothstep(u_ln.z-u_vh*.42,u_ln.z,A.y),out_=clamp(far/(u_css.x*.42),0.,1.);if(A.y<u_ln.y+u_vh*.05*z||far<len*mix(.10,mix(.50,.62,step(1.5,z)),min(z,1.))||g.x>mix(.25,1.25,full)+.75*out_-end*(1.35-out_*1.0)-z*.10-.40*step(2.5,z)||(z>2.5&&far<len*.9)||quiet(A).r>.26)continue;`,
  `      float a0=(A.x<u_css.x*.5?-.45:3.59)+(h.y-.5)*2.1,a=a0+sin(T*(.32+.2*g.y)+h.x*6.3)*.04*(1.+z)+(noise(vec2(A.x*.0032/u_k-T*.42,A.y*.0016/u_k))-.45)*.3;q=vec2(cos(a)*q.x+sin(a)*q.y,-sin(a)*q.x+cos(a)*q.y);`,
  `      vec3 l=leaf(q,len,step(.52,g.y));if(l.z>2.)continue;vec2 ax=vec2(cos(a0),sin(a0))*len,sd=vec2(-ax.y,ax.x)*.26;float Q=max(max(max(quiet(A+ax*.9).r,quiet(A-ax*.9).r),max(quiet(A+ax*.45).r,quiet(A-ax*.45).r)),max(quiet(A+sd).r,quiet(A-sd).r)),lit=1.-smoothstep(.03,.4,Q);`,
  `      vec3 li=mix(mix(PAPER,RED,.72),mix(RED,DARK,.6),min(z*.42,1.));float cv=max(l.y,l.x*step(l.z,.8))*mix(.5,1.,lit);col+=(1.-col.a)*cv*vec4(mix(pap*mix(1.,.975,z*.5),li,l.x*mix(.05,.95,lit)),1.);if(col.a>.99)return col;}}`,
  `  return col;`,
  `}`,
  // ── someone ── Facing us, arms open. One line goes out from the middle of
  // the mark at their belly to the edge of the page, and where it
  // passes over them it swells. Nothing outlines them. The water brings
  // light: down to the belly, then to the hands and the feet. They only
  // breathe: the arms rise and settle by a few pixels, the hands a moment
  // behind.
  `float br(float q){q=fract(q);return q<.42?smoothstep(0.,1.,q/.42):1.-smoothstep(0.,1.,(q-.42)/.58);}`,
  `vec3 someone(vec2 P,vec3 col,float hush){`,
  `  float H=u_per.z,top=u_ln.z-u_vh*.5;if(P.y<top||P.y>u_eb.y+u_eb.w)return col;`,
  `  vec2 b=(P-vec2(u_per.x,u_per.w))/H;float far=smoothstep(.08,.44,abs(b.x))*smoothstep(.44,.34,b.y),lift=br(u_inh-.07*far),was=b.y;`,
  `  b.y+=lift*(.0076*far*far+.0022*smoothstep(.5,.2,b.y));b.x*=1.-.010*lift*exp(-pow((b.y-.27)/.08,2.));`,
  `  vec2 uv=(b-u_fb.xy)/u_fb.zw,v=vec2(b.x,b.y-(u_per.y-u_per.w)/H);vec4 m=min(uv.x,uv.y)<=0.||max(uv.x,uv.y)>=1.?vec4(0.,0.,.5,0.):texture(u_fig,uv);`,
  `  float q=length(v),come=smoothstep(-.04,.12,u_fed-was),woke=smoothstep(.38,.52,u_fed),Z=m.r,F_=m.g*mix(.62,1.,come),D=m.b,N=m.a,disc=smoothstep(.163,.054,q),R=.9,gp=H/80.*(1.+max(q-.5,0.)/R),swell=.84+.16*lift;`,
  `  float wob=(noise(b*2.65+3.)-.5)*2.*smoothstep(.25,.9,q)+(noise(b*32.+40.)-.5)*(.16+.3*disc),ph=(q<.5?q*80.:40.+80.*R*log(1.+(q-.5)/R))-atan(v.y,v.x)/6.2832-Z*2.3*smoothstep(.062,.17,q)+wob;`,
  `  float wave=exp(-pow((q-u_beat)/mix(.06,.12,smoothstep(.2,1.2,q)),2.))*(1.-smoothstep(1.1,1.8,q))*woke,seen=smoothstep(top,top+u_vh*.5,P.y)*(1.-smoothstep(u_eb.y+H*.10,u_eb.y+H*.55,P.y)),in_=max(F_,disc);`,
  `  float t=(.05+.02*noise(b*5.+5.)+.06*wave)/sqrt(gp*80./H)+.075*N*N*(1.-F_)+F_*mix(.09,.325,D)*(1.+.2*wave);t=mix(t,.225+.09*(noise(b*27.+9.)-.5),disc*mix(.55,1.,smoothstep(.116,.062,q)));`,
  // the light is in the paper, under the lines
  `  float core=exp(-pow(q/.135,2.))*woke,spill=(.62*N*swell*come+(.42*exp(-pow(q/.36,2.))+.20*exp(-pow(q/.8,2.)))*woke*swell+.2*wave*exp(-q*1.2));`,
  `  col=mix(col,vec3(1.,.80,.50),min(spill,.95)*seen);col=mix(col,vec3(1.,.665,.30),min(((.86-.42*D)*swell+.25*far)*F_*come,1.));col=mix(col,vec3(1.,.93,.70),min((.95*core+.4*F_*(1.-D)*exp(-pow(q/.34,2.))*come)*swell,1.));`,
  `  float hot=clamp(.4*core+.4*wave*(1.-.45*F_)+.16*N*(1.-F_)*come,0.,1.);vec3 pen=mix(mix(RED,vec3(.44,.03,.06),F_*smoothstep(.5,1.,D)*.6),vec3(.88,.27,.09),hot);`,
  `  return mix(col,pen,lines(ph,t,gp)*mix(mix(.6,.95,smoothstep(.05,.17,t)),1.,in_)*mix(1.,.5,smoothstep(.7,1.5,q))*seen*mix(hush,1.,in_));`,
  `}`,
  // ── the roots, and the word they grow into ──
  `vec4 ends(vec2 P){vec2 u=(P-u_eb.xy)/u_eb.zw;if(min(u.x,u.y)<0.||max(u.x,u.y)>1.)return vec4(80.,0.,.5,0.);vec4 n=textureLod(u_end,u,0.);return vec4(n.r*64.,n.g,n.b*64.,n.a);}`,
  // It is a button, and behaves as one. u_btn: how far it has lifted, how far
  // it is pushed in, and where the pointer is.
  `float wordIn(vec2 P){vec2 u=(P-u_wb.xy)/u_wb.zw;return min(u.x,u.y)<=0.||max(u.x,u.y)>=1.?-60.:-textureLod(u_word,u,0.).r*u_wb.z;}`,
  `vec3 begin(vec2 P,vec3 col,float hush){`,
  `  if(P.y<u_eb.y)return col;float up=u_btn.x*(1.-u_btn.y),in_=u_btn.y,warm_=exp(-dot(P-u_btn.zw,P-u_btn.zw)/(250.*250.*u_k*u_k))*max(u_btn.x,in_);`,
  `  vec4 n=ends(P);float go=smoothstep(0.,1.,(u_down-P.y)/(u_vh*.55)-n.a*.9),beat=fract((P.y-u_eb.y)/(u_vh*1.7)-T*.17);`,
  `  if(n.r<2.5&&go>.01){float rr=n.b,c=max(n.r+rr,0.),run=exp(-pow((fract(beat+n.a*.10)-.5)*7.,2.)),w=rr*mix(.35,1.,go)*(1.+.25*warm_)+(noise(P*.19/max(u_k,.8))-.5)*.9*smoothstep(2.,5.,rr);col=mix(col,mix(mix(mix(RED,vec3(.45,.02,.045),.3),vec3(.95,.45,.17),run*.8),vec3(.93,.33,.10),warm_*.85),hand(w-c,w,n.g*1000./u_k,3.5*max(u_k,.8),max(.7*run,warm_*.6))*smoothstep(0.,.5,go)*mix(.35,1.,hush)*.95);}`,
  `  float here=smoothstep(0.,1.,(u_down-P.y)/(u_vh*.42)-.25-.3*noise(P*.02/u_k));if(here<=0.)return col;`,
  // lifted: its shadow falls on the paper below it. Pushed in: the paper
  // stands up round it
  `  if(up>.01){float d=wordIn(P-vec2(5.,15.)*up*u_k);col=mix(col,vec3(.40,.13,.09),smoothstep(-17.*u_k,9.*u_k,d)*.44*up*here);}`,
  `  vec2 Q=P+vec2(0.,(8.*up-3.*in_)*u_k),u=(Q-u_wb.xy)/u_wb.zw;`,
  `  if(in_>.01){float low=wordIn(Q-vec2(1.,3.2)*u_k),d0=wordIn(Q);col=mix(col,vec3(1.,.99,.95),smoothstep(-.8,.8,low)*smoothstep(.8,-.8,d0)*in_*here);}`,
  `  if(min(u.x,u.y)>0.&&max(u.x,u.y)<1.){vec4 f=textureLod(u_word,u,0.);float S=u_wb.z,in0=-f.r*S+(noise(Q*.11/u_k)-.5)*2.6*u_k,in2=smoothstep(-.7,.7,in0),run=exp(-pow((beat-.5)*7.,2.));if(in2>0.){`,
  `    float gp=6.2*u_k,x=in0/gp+(noise(Q*.021/u_k)-.5)*1.5,id=floor(x),split=lines(x,.055+.10*noise(vec2(f.g*60.,id*3.)),gp)*smoothstep(.22,.48,noise(vec2(f.g*38.+id*7.,id*1.9)))*smoothstep(1.5*u_k,4.*u_k,in0);`,
  `    vec3 wood=mix(RED,vec3(.50,.022,.048),.55*noise(vec2(f.g*44.,id*5.)));wood=mix(wood,vec3(.90,.27,.09),max(run*.72,warm_*.80));wood=mix(wood,vec3(1.,.60,.38),smoothstep(3.6*u_k,1.2*u_k,in0)*smoothstep(-4.*u_k,4.*u_k,-wordIn(Q+vec2(0.,-4.)*u_k)+4.*u_k)*.30*up);`,
  `    vec3 cut_=mix(wood,mix(PAPER,vec3(1.,.84,.6),max(run,warm_)),split*.80);`,
  `    if(in_>.01){float s=0.;for(int i=1;i<=4;i++)s+=smoothstep(1.,-1.,wordIn(Q-vec2(1.2,4.)*float(i)*1.1*u_k));cut_=mix(cut_,vec3(.26,.008,.028),smoothstep(0.,.9,s*.25)*.90*in_);cut_*=1.-.12*in_;}`,
  `    col=mix(col,cut_,in2*here);}}`,
  `  return col;`,
  `}`,
  // A press sends rings out over everything.
  `vec3 rung(vec2 P,vec3 col){float R=length(P-u_hit.xy),f=(120.*u_hit.z+1500.*u_hit.z*u_hit.z)*u_k*1.1;for(int i=0;i<4;i++){float z=float(i),q=R-f+z*(20.+9.*z)*u_k+(noise(P*.02/u_k+z*5.)-.5)*8.*u_k;col=mix(col,mix(RED,vec3(.93,.36,.14),.35*z),ink(q,(2.4-.45*z)*u_k)*smoothstep(0.,.06,u_hit.z)*u_hit.w*(1.-.2*z)*smoothstep(0.,14.*u_k,R));}return mix(col,vec3(1.,.80,.50),.32*exp(-pow((R-f)/(90.*u_k),2.))*u_hit.w);}`,
  // ── a picture ── printed into the page in the same two inks, as lines that
  // thicken where it is dark. Its edge is those lines thinning out.
  // Pointed at, or playing, it has its own colours.
  `vec3 ramp(float l){vec3 c=mix(BLACK,vec3(.42,.040,.055),smoothstep(0.,.32,l));c=mix(c,vec3(.72,.19,.14),smoothstep(.22,.52,l));c=mix(c,vec3(.90,.62,.46),smoothstep(.44,.74,l));return mix(c,PAPER*1.02,smoothstep(.66,.98,l));}`,
  `vec2 cover(vec2 uv,float box,float pic){return box>pic?vec2(uv.x,.5+(uv.y-.5)*pic/box+(1.-pic/box)*.2):vec2(.5+(uv.x-.5)*box/pic,uv.y);}`,
  // a portal with no picture opens on the page's own hills, or on still water
  // with light coming across it
  `vec3 place(int kind,vec2 p,float seed){`,
  `  float t=T+seed*31.,l=1.;if(kind==2||kind==0){for(int i=0;i<7;i++){float z=float(i),h=.28-z*.12+.2*(fbm(vec2(p.x*(1.2+z*.3)+z*5.3+seed*9.,z),4)-.45);l=mix(l,mix(.86,.22,z/6.)+(h-p.y)*.9,smoothstep(.003,-.003,p.y-h));}return vec3(l);}`,
  `  float sea=.12,x=p.x-.18;l=.90+.10*exp(-x*x*3.-max(p.y-sea,0.)*3.)-.14*smoothstep(.12,.6,p.y);if(p.y<sea){float y=sea-p.y,v=log(1.+y*15.)*6.+(noise(vec2(p.x*2.6+t*.1,y*9.-t*.2))-.5)*1.5,n=noise(vec2(p.x*(3.6-2.*y)+t*.12,v*.9));l=mix(.60,.22,smoothstep(0.,.62,y));l+=.22*smoothstep(.42,.78,n);l=mix(l,.98,exp(-pow(x/(.07+y*.34),2.))*smoothstep(.40,.60,noise(vec2(p.x*9.,v*1.5-t*.4)))*.9);}return vec3(l);`,
  `}`,
  `vec3 prints(vec2 P,vec3 col){`,
  `  for(int i=0;i<${WINS};i++){vec4 w=u_win[i];if(w.z<=0.||P.x<w.x||P.x>w.x+w.z||P.y<w.y||P.y>w.y+w.w)continue;float op=u_wi[i].z,hot=u_wi[i].w,pic=u_wi[i].y;if(op<=.01)continue;`,
  `    float day=smoothstep(.2,.5,P.y>u_nb.w?1.:0.),soft=mix(64.,110.,step(50.,abs(pic)))*u_k;vec2 h=w.zw*.5,p=P-w.xy-h;soft=min(soft,h.y*.42);`,
  `    float sd=-sdBox(p,h,soft*.9),e=clamp((sd+(fbm(P*.014/u_k,3)-.47)*soft*1.1)/soft,0.,1.)*smoothstep(0.,soft*.22,sd);e*=smoothstep(0.,1.,op*1.6-length(p/h)*.42);if(e<=0.)continue;`,
  `    float asp=w.z/w.w;vec2 par=vec2(u_ptr.x*.012,(w.y+h.y-u_scroll-u_vh*.5)/u_vh*.03),uv=(P-w.xy)/w.zw;uv.y=1.-uv.y;uv=(uv-.5)*.95+.5+par*vec2(.6,.5)+drag(P)*.00012;vec3 k;`,
  `    if(pic<0.)k=place(int(u_wi[i].x),(P-w.xy-h)/w.w*vec2(1,-1)+par,float(i)*.37);else k=abs(pic)>50.?texture(u_film,cover(uv,asp,u_filmA)).rgb:texture(u_pics,vec3(cover(uv,asp,16./9.),pic)).rgb;`,
  `    float l=pic<0.?k.r:day>.5?smoothstep(.0,.86,pow(lum(k),.8)):smoothstep(.04,1.12,pow(lum(k),.56)),gp=3.7*max(u_k,.8),v=(P.y+(noise(P*vec2(.0055,.012)/u_k)-.5)*34.*u_k+(l-.5)*2.4)/gp,much=day>.5?1.-l:l;`,
  `    float ln=lines(v,.56*pow(much,.8)*smoothstep(0.,.9,e),gp)*smoothstep(.02,.16,much);vec3 pen=mix(PAPER,mix(DARK,RED,.45+.4*l),day);`,
  `    col=mix(col,ramp(l)*mix(vec3(1.,.90,.74),vec3(1.),day),smoothstep(.35,1.,e)*mix(smoothstep(.03,.30,l)*.90,.72,day));col=mix(col,mix(pen,day>.5?ramp(l*.55):ramp(.35+l*.7),smoothstep(.5,1.,e)*.7),ln*.92);`,
  `    col=mix(col,pic<0.?ramp(l):k,hot*smoothstep(.18,.62,e));}`,
  `  return col;`,
  `}`,
  `void main(){`,
  `  vec2 P=vec2(gl_FragCoord.x/u_dpr,u_top+u_css.y-gl_FragCoord.y/u_dpr);vec2 q_=quiet(P);float hush=1.-.90*smoothstep(.05,.6,q_.r),seen=1.;vec4 n=net(P-vec2(0.,u_sk.x*smoothstep(u_sk.z,u_sk.w,P.y)));vec3 col;TH=thr(P.y);TD=(P.x-TH.x)/sqrt(1.+TH.w*TH.w);`,
  `  if(P.y<u_dawn.x){`,
  `    if(P.y<u_heat.y+170.*u_k&&heat(P)<1.){col=bone(P,q_,n,hush);if(heat(P)>.86)col=mix(col,earth(P,n,hush),smoothstep(.86,1.,heat(P)));}else col=earth(P,n,hush);`,
  `    col=rootsOn(P,n,col,hush,1.-smoothstep(.40,.66,heat(P)));`,
  `  }else{`,
  `    vec3 pap=paper(P);col=pap;bool wild=P.y>u_ln.y-u_vh*.2&&P.y<u_ln.z+u_vh*.2;vec4 front=wild?leaves(P,1,4,pap):vec4(0.);if(front.a>.985)col=front.rgb;else{float rise=rising(P);if(rise<1.2)col=warm(clamp(1.-rise,0.,1.))*pap/PAPER;`,
  // the sky, and the sun: a round of light, low over the water, and the mark
  // it was drawn as
  `    if(P.y<u_wat.y+60.*u_k){`,
  // the land is in front: nothing behind it needs drawing
  `      if(P.y<u_wat.y&&landAt(P).r>5.*u_k){}`,
  `      else if(P.y<u_wat.x)col=mix(col,evening(P,hush),smoothstep(.72,1.30,rise));else col=water(P,col,hush);`,
  // the horizon: one drawn line
  `      if(abs(P.y-u_wat.x)<6.*u_k)col=mix(col,mix(RED,vec3(.95,.50,.22),exp(-pow((P.x-u_sun.x)/(u_sun.z*1.7),2.))*u_lit),ink(P.y-u_wat.x+(noise(vec2(P.x*.02,1.))-.5)*1.6,(.5+.7*noise(vec2(P.x*.011,4.)))*u_k)*.85*hush);`,
  `      }`,
  `    col=plunge(P,col,pap);col=land(P,col,pap,hush);col=pool(P,col);col=ground(P,col,hush);`,
  `    if(P.y>u_ln.z-u_vh*.6){col=thread(P,col,1.);col=begin(P,col,hush);col=someone(P,col,hush);}`,
  `    if(wild){vec4 v=leaves(P,0,1,pap);col=col*(1.-v.a)+v.rgb;}`,
  `    if(P.y<u_dawn.y+u_vh*.2){float m=hairs(P,rise);if(m>0.)col=mix(col,mix(earth(P,n,hush),RED*.86,smoothstep(.12,.75,rise)),m);}`,
  `    if(P.y<u_wat.x+40.*u_k)col=mix(col,rootsOn(P,n,col,hush,smoothstep(.22,.55,rise)),P.y<u_wat.x?1.:1.-u_lit);`,
  `    if(P.y<=u_ln.z-u_vh*.6)col=thread(P,col,1.);col=col*(1.-front.a)+front.rgb;}`,
  `  }`,
  `  if(P.y<u_nm.y+u_nm.w+190.*u_k)col=pressed(P,col);`,
  `  col=prints(P,col);if(u_hit.w>0.)col=rung(P,col);`,
  `  col+=(hash(gl_FragCoord.xy+fract(T*7.13)*61.)-.5)*.012;o=vec4(clamp(col,0.,1.),1.);`,
  `}`,
].join('\n');
