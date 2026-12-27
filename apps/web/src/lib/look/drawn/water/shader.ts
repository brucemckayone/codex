/**
 * Explore's ground, for a visitor: water in red lines on parchment, and land
 * whose own fine lines follow the water. In the evening those lines close up
 * until the page is dark and the water is cream; in the morning they open
 * again, and at the end all of it comes into a lake. The colours, the line
 * and the lake are the front page's (`../land/shader`), so it is one hand.
 *
 * PORTED AS IT WAS from the prototype (`front/explore/world.js`): a number
 * changed here changes the picture that was approved. One thing is added: in
 * the dark theme it is night all the way down, so there the lake is lit less,
 * and the mark is in the ink of the night.
 * One line a string, so that what explains a line is not sent with it.
 */
export const FRAG = [
  `#version 300 es`,
  `precision highp float;out vec4 o;`,
  `uniform sampler2D u_riv,u_quiet,u_field,u_bank;uniform vec2 u_css,u_page,u_rn,u_eye;uniform float u_dpr,u_top,u_time,u_vh,u_k,u_pulse,u_come;uniform vec4 u_dusk,u_lake;uniform vec3 u_mark,u_touch;uniform vec2 u_rib,u_six;`,
  `float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`,
  `vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}`,
  `float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}`,
  `const mat2 ROT=mat2(.8,.6,-.6,.8);`,
  `float fbm(vec2 p,int o){float v=0.,a=.5;for(int i=0;i<6;i++){if(i>=o)break;v+=a*noise(p);p=ROT*p*2.02+vec2(1.7,9.2);a*=.5;}return v;}`,
  `float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}`,
  `#define T u_time`,
  `const vec3 PAPER=vec3(.957,.910,.824),RED=vec3(.659,.051,.078),MARK=vec3(.835,.090,.055),DARK=vec3(.165,.051,.059),BLACK=vec3(.102,.012,.016),EMBER=vec3(.957,.545,.215),GLOW=vec3(1.,.80,.50);`,
  `float ink(float v,float w){float p=.75/u_dpr;return smoothstep(w+p,w-p,abs(v))*min(1.,w/.32);}`,
  `float lines(float ph,float h,float sp){float p=.7/(sp*u_dpr);return smoothstep(h+p,h-p,abs(fract(ph)-.5));}`,
  // u_rib: how many ribbons, and how many rows of the page one row of the picture
  // holds
  `vec4 riv(int i,int j){int p=int(u_rib.y);return texelFetch(u_riv,ivec2((i%p)*int(u_rib.x)+j,i/p),0);}`,
  `vec3 paper(vec2 P){return PAPER*(1.+(fbm(P*.0017,3)-.45)*.034+(noise(P*.6)-.5)*.012);}`,
  `vec3 warm(float t){vec3 c=mix(PAPER,vec3(.985,.835,.590),smoothstep(.02,.30,t));c=mix(c,vec3(.940,.515,.225),smoothstep(.24,.47,t));c=mix(c,vec3(.62,.070,.070),smoothstep(.42,.64,t));return mix(c,DARK,smoothstep(.60,.90,t));}`,
  `float night(vec2 P){if(P.y<u_dusk.x-260.*u_k||P.y>u_dusk.w+260.*u_k)return 0.;float w=(fbm(P*vec2(.0019,.0026)/u_k+3.,4)-.47)*330.*u_k;return min(clamp((P.y-u_dusk.x+w)/(u_dusk.y-u_dusk.x),0.,1.),1.-clamp((P.y-u_dusk.z+w)/(u_dusk.w-u_dusk.z),0.,1.));}`,
  // A hill, seen from above: one thin line for every rise.
  `float rise(vec2 P){return fbm(P*vec2(.0021,.0034)/u_k+11.,3)*12.;}`,
  `float hills(vec2 P){float a=rise(P),e=2.*u_k;vec2 d=vec2(rise(P+vec2(e,0.))-a,rise(P+vec2(0.,e))-a)/e;return ink((fract(a)-.5)/max(length(d),.004),(.35+.75*noise(P*.007/u_k+3.))*max(u_k,.8));}`,
  // The strokes of the water at one density. ph counts lines across it, s is how
  // far along, sp how far apart they are.
  `float strokes(float ph,float s,float sp){float id=floor(ph),h=hash(vec2(id,4.)),n=noise(vec2(s*.0088/u_k-T*.56+h*40.,id*1.7)),w=(.22+1.75*pow(smoothstep(.30,.92,n),1.3))*max(u_k,.8);return ink((fract(ph)-.5)*sp,min(w,sp*.42))*smoothstep(.27,.46,n);}`,
  // the lake at the end: long flat strokes with the light lying across them
  `vec3 lake(vec2 P,vec3 col,float hush,float t,out float on){`,
  `float d=P.y-u_lake.x;on=0.;if(d<-240.*u_k)return col;on=smoothstep(-200.*u_k,60.*u_k,d+(noise(vec2(P.x*.004,3.))-.5)*160.*u_k);float s0=9.*u_k,s1=30.*u_k,L=430.*u_k;d+=260.*u_k;float sp=s1-(s1-s0)*exp(-d/L),v=(L/s1)*log((s1*exp(d/L)-(s1-s0))/s0);`,
  `if(u_touch.z>0.){float l=length(P-u_touch.xy);v+=sin(l*.05/u_k-T*5.)*exp(-l/(320.*u_k))*u_touch.z*.6;}`,
  `v+=(noise(vec2(P.x*.0040/u_k+T*.045,v*.17-T*.12))-.5)*2.6+(noise(vec2(P.x*.0125/u_k-T*.12,v*.45+T*.07))-.5)*.8;`,
  `float id=floor(v),h=hash(vec2(id,1.)),n=noise(vec2(P.x*.0052/u_k+h*50.+T*(.07+.10*h),id*1.3)),x=(P.x-u_lake.z)/(u_lake.w*(.7+d/(u_vh*.9))),path=exp(-x*x),spark=smoothstep(.26,.74,noise(vec2(P.x*.021/u_k+h*31.,id*2.3-T*.55))),a=lines(v,.27*smoothstep(.34,.86,n)*(1.+.6*path),sp);`,
  `col=mix(col,mix(vec3(1.,.855,.63),vec3(.66,.17,.08),t),path*mix(.60,.34,t)*on);a*=1.-path*spark*.92;return mix(col,mix(mix(RED,vec3(.78,.27,.17),t),MARK,path),a*.62*hush*on*(1.-smoothstep(u_lake.y-u_vh*.35,u_lake.y,P.y)));`,
  `}`,
  `void main(){`,
  `vec2 P=vec2(gl_FragCoord.x/u_dpr,u_top+u_css.y-gl_FragCoord.y/u_dpr);vec2 q=textureLod(u_quiet,P/u_page,0.).rg;`,
  // r: right under a word, where even the water goes. g: near words and pictures,
  // where the land goes quiet
  `float hush=1.-.94*smoothstep(.05,.6,max(q.r,q.g)),wet=1.-smoothstep(.22,.72,q.r),t=night(P),day=1.-smoothstep(.40,.62,t);`,
  // the ribbons
  `float f=clamp((P.y-u_rn.x)/4.,0.,u_rn.y-2.01);int i=int(f);f=fract(f);float D=1e5,S=0.,ph=0.,sp=0.,in_=-1.;`,
  `for(int j=0;j<int(u_rib.x);j++){vec4 a=riv(i,j),b=riv(i+1,j),e=mix(a,b,f);float wd=max(e.y-e.x,.5),u=(P.x-e.x)/wd,lean=mix(b.x-a.x,b.y-a.y,clamp(u,0.,1.))/4.,c=inversesqrt(1.+lean*lean),d=max(e.x-P.x,P.x-e.y)*c;`,
  `if(d<D){D=d;S=e.z;ph=float(j)*40.+u*e.w;sp=wd*c/max(e.w,.01);in_=u;}}`,
  `if(P.y<u_rn.x)D=max(D,length(vec2(D,u_rn.x-P.y)));float far=textureLod(u_bank,P/u_page,0.).r;`,
  `float lk;vec3 pap=paper(P),col=t>0.?warm(clamp(t+(noise(P*.0032/u_k+vec2(T*.05,-T*.09))-.5)*.10*smoothstep(0.,.2,t),0.,1.))*pap/PAPER:pap;`,
  `if(t>.8)col=mix(col,mix(DARK,BLACK,.75*smoothstep(.25,.8,fbm(P*.0011/u_k+7.,3)))*(1.+(noise(P*.6)-.5)*.05),smoothstep(.8,1.,t));`,
  // the land: its lines run beside the water, close at the bank and wider away from
  // it
  `float g=max(far,0.),L=430.*u_k,gp=15.*u_k*(1.+g/L),lp=L/(15.*u_k)*log(1.+g/L)+(noise(P*.0046/u_k)-.5)*4.2*smoothstep(0.,120.*u_k,g)+(noise(P*.013/u_k)-.5)*.35,h=(.42+.95*noise(P*.007/u_k+3.))*max(u_k,.8)/gp;`,
  `h=mix(h,.58,smoothstep(.12,1.02,t))*mix(1.,.62+.78*noise(P*vec2(.0046,.013)/u_k+20.),smoothstep(.05,.3,t)*(1.-smoothstep(.72,.95,t)));if(t>.9)h=mix(h,.035+.05*noise(P*.006/u_k),smoothstep(.9,.98,t));`,
  `float la=lines(lp,h,gp)*smoothstep(0.,9.*u_k,D)*mix(mix(.42,.30,smoothstep(0.,500.*u_k,g))*hush,mix(1.,.55*hush,smoothstep(.86,1.,t)),smoothstep(.2,.6,t));`,
  // where the streams run side by side, lines beside each of them would stand like
  // planks. There, only the bank keeps its lines, and the land between is a hill
  `float side=smoothstep(u_six.x-90.*u_k,u_six.x+70.*u_k,P.y)*smoothstep(u_six.y+70.*u_k,u_six.y-90.*u_k,P.y);if(side>0.)la=mix(la,max(la*exp(-g*g/(260.*u_k*u_k))*.8,hush>.12&&g>4.*u_k?hills(P)*.40*hush*smoothstep(4.*u_k,22.*u_k,g):0.),side);`,
  `col=lake(P,col,hush,t,lk);la*=1.-lk;`,
  `col=mix(col,mix(mix(mix(RED,vec3(.43,.030,.050),smoothstep(.08,.42,t)),DARK,smoothstep(.45,.85,t)),vec3(.36,.065,.07),smoothstep(.88,1.,t)),min(la,1.));`,
  // the water
  `if(D<7.*u_k&&P.y>u_rn.x&&P.y<u_rn.x+u_rn.y*4.){`,
  `float come=smoothstep(u_come,u_come-160.*u_k,P.y),wash=smoothstep(1.,-9.*u_k,D),light=exp(-pow((fract(S*.00062/u_k-T*.045+.11*sin(ph*.35))-.5)*5.2,2.));`,
  `col=mix(col,mix(mix(vec3(.30,.06,.05),vec3(.62,.23,.10),light),mix(vec3(.985,.945,.868),vec3(1.,.850,.600),light),day),wash*come*mix(.55,.85,day)*wet*(1.-lk));`,
  `ph+=((noise(vec2(S*.0058/u_k-T*.30,ph*.21+3.))-.5)*3.4+(noise(vec2(S*.017/u_k-T*.62,ph*.45))-.5)*1.1)*smoothstep(1.2*u_k,3.4*u_k,sp)*smoothstep(0.,-14.*u_k,D);`,
  `float lod=max(0.,log2(3.6*u_k/max(sp,.05))),l0=floor(lod),k0=exp2(-l0),a=strokes(ph*k0,S,sp/k0);if(lod>0.)a=mix(a,strokes(ph*k0*.5,S,sp/k0*2.),fract(lod));`,
  `float many=smoothstep(9.*u_k,14.*u_k,sp);if(many>0.)a=max(a,strokes(ph*2.+.5,S*1.3,sp*.5)*.7*many);`,
  `a*=smoothstep(4.*u_k,-3.*u_k,D+(noise(vec2(S*.02/u_k,floor(ph)))-.5)*7.*u_k);`,
  `vec3 pen=mix(mix(vec3(.93,.80,.66),GLOW,light*.8),mix(RED,vec3(.90,.33,.12),light*.55),day);pen=mix(pen,mix(vec3(.85,.20,.14),vec3(.45,.02,.04),day),.45*step(.72,hash(vec2(floor(ph),9.))));`,
  `col=mix(col,pen,a*.95*come*wet*(1.-lk));`,
  `}`,
  // the mark it rises from
  `if(u_mark.z>0.&&P.y<u_mark.y+u_mark.z){vec2 u=u_eye+(P-u_mark.xy)*vec2(1,-1)/u_mark.z;if(max(abs(u.x-.5),abs(u.y-.5))<.5){vec3 m=textureLod(u_field,u,0.).rgb;float p=exp(-pow((m.g-u_pulse)*4.,2.)),aa=.85/u_dpr;col=mix(col,mix(mix(RED,vec3(.91,.38,.29),t),vec3(.90,.27,.10),.62*p),smoothstep(aa,-aa,m.r*u_mark.z-.15-.35*p));}}`,
  `if(u_touch.z>0.){float l=length(P-u_touch.xy),w=0.;for(int n=0;n<3;n++){float r=(1.-u_touch.z)*420.*u_k-float(n)*46.*u_k;if(r>0.)w=max(w,ink(l-r-(noise(P*.03)-.5)*5.,.7)*exp(-pow((noise(P*.012+float(n)*3.)-.6)*2.2,2.)));}col=mix(col,mix(PAPER,RED,day),w*u_touch.z*.8*hush);}`,
  `col+=(hash(gl_FragCoord.xy+fract(T*7.13)*61.)-.5)*.012;o=vec4(clamp(col,0.,1.),1.);`,
  `}`,
].join('\n');
