/**
 * The horizon at the top of For you: the sun where it is at this hour over
 * still water, in the look's own pen lines; at night the mark is the moon.
 * Drawn for a few seconds, then nothing runs (`./horizon`).
 *
 * u_css, u_dpr  the box in CSS pixels, and the screen's own pixels to one
 * u_hy          how far down the horizon is; u_sun: x, y and radius
 * u_say         the greeting's box: the lines keep out of its way
 * u_l           the light: gold, pink, dusk, night
 */
export const HORIZON_FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D u_mark;
uniform vec2 u_css;
uniform vec3 u_sun,u_paper,u_ink,u_deep;
uniform vec4 u_say,u_l;
uniform float u_bar,u_dpr,u_time,u_hy,u_k,u_dark;
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
}
const mat2 ROT=mat2(.8,.6,-.6,.8);
float fbm(vec2 p,int o){
  float v=0.,a=.5;
  for(int i=0;i<6;i++){
    if(i>=o)break;
    v+=a*noise(p);
    p=ROT*p*2.02+vec2(1.7,9.2);
    a*=.5;
  }return v;
}
float lines(float ph,float h,float sp){
  float p=.7/(sp*u_dpr);
  return 1.-smoothstep(h-p,h+p,abs(fract(ph)-.5));
}
/* u_l: gold, pink, dusk, night */
vec3 wash(vec2 P){
  float v=max(u_hy-P.y,0.)/u_hy,dx=(P.x-u_sun.x)/u_css.x,d=length((P-u_sun.xy)*vec2(1.,1.15))/u_sun.z;
  vec3 c=u_paper;
  float cl=(fbm(vec2(P.x*.0032,P.y*.013)+3.,4)-.46);
  vec3 rose=mix(vec3(.945,.560,.575),vec3(.50,.10,.13),u_dark),peach=mix(vec3(.985,.690,.480),vec3(.62,.20,.10),u_dark),gold=mix(vec3(1.,.815,.480),vec3(.80,.40,.14),u_dark),night=mix(vec3(.800,.640,.575),vec3(.165,.035,.045),u_dark);
  c=mix(c,night,u_l.z*clamp(.20+.62*v+cl*.5,0.,.78)*(1.-.75*exp(-d*.42)));
  c=mix(c,rose,u_l.y*clamp(exp(-pow((v-.40-cl*.5)/.36,2.))*(.35+.62*exp(-dx*dx*5.)),0.,.92));
  c=mix(c,peach,max(u_l.y,.35*u_l.x)*clamp(exp(-pow((v-.10)/.20,2.))*(.25+.75*exp(-dx*dx*7.))+cl*.2*u_l.y,0.,.95)*(1.-.6*u_l.w));
  c=mix(c,gold,u_l.x*clamp(.95*exp(-d*d*.16)+.45*exp(-v*7.)*exp(-dx*dx*9.),0.,.96)*(1.-.55*u_l.w));
  return c;
}
float marked(vec2 P,float R){
  vec2 u=(P-u_sun.xy)/(R*2.)+.5;
  return texture(u_mark,clamp(u,.01,.99)).a*(1.-smoothstep(.480,.497,length(u-.5)));
}
void main(){
  vec2 P=vec2(gl_FragCoord.x/u_dpr,u_css.y-gl_FragCoord.y/u_dpr);
  vec2 q=abs(P-u_say.xy-u_say.zw*.5)-u_say.zw*.5;
  float hush=smoothstep(8.,92.,length(max(q,0.)))*mix(1.,smoothstep(54.,104.,P.y),u_bar);
  vec3 c;
  float R=u_sun.z;
  if(P.y<u_hy){
    c=wash(P);
    float v=(u_hy-P.y)/u_hy,d=length(P-u_sun.xy),gap=mix(13.,9.,u_l.z)*u_k,w=(noise(P*.0062/u_k+2.)-.5)*44.*u_k+(noise(P*.0021/u_k+9.)-.5)*96.*u_k,ph=(d+w*smoothstep(R*1.1,R*3.4,d))/gap+(noise(P*.013)-.5)*.3-u_time*.05;
    float h=(.045+.075*noise(P*vec2(.006,.012)/u_k+3.)+u_l.z*.105*smoothstep(R*1.4,R*6.,d)*(.4+.6*v))*mix(.75,1.3,noise(P*vec2(.004,.017)+30.)),al=(mix(.42,.48,u_l.z)+.2*exp(-(d-R)/(R*1.4)))*smoothstep(R*1.02,R*1.16,d);
    c=mix(c,mix(u_ink,u_deep,u_l.z*.35*(1.-u_dark)),lines(ph,h,gap)*al*hush);
    float disc=1.-smoothstep(-.8,.8,(d-R*.985)*u_dpr);
    vec3 face=mix(mix(vec3(1.,.955,.850),vec3(1.,.840,.560),u_l.x*smoothstep(.1,1.,d/R)),vec3(.985,.955,.890),u_l.w);
    face=mix(face,mix(vec3(.96,.80,.58),vec3(.90,.42,.16),1.-u_l.w),u_dark*.8);
    c=mix(c,face,disc*mix(1.,.85,u_l.w));
    c=mix(c,mix(u_ink,vec3(.55,.03,.05),u_dark),marked(P,R)*mix(.92,1.,u_l.w));
  }
  else{
    float y=P.y-u_hy,D=u_css.y-u_hy,v=log(1.+y*.16/u_k)*4.6+(noise(vec2(P.x*.0050/u_k+u_time*.05,y*.10-u_time*.14))-.5)*1.5,id=floor(v),r=hash(vec2(id,2.)),n=noise(vec2(P.x*.0062/u_k+r*40.+u_time*(.07+.08*r),id*1.7));
    float x=(P.x-u_sun.x)/(R*(.70+y/D*1.0)),path=exp(-x*x)*smoothstep(-.7,.15,(u_hy-u_sun.y)/R+.35),fade=1.-smoothstep(.15,1.,y/D+(noise(P*.006)-.5)*.35);
    c=mix(u_paper,wash(vec2(P.x,u_hy-y*1.6)),fade*.85);
    c=mix(c,mix(vec3(1.,.86,.62),vec3(.96,.52,.24),u_l.y*.7+u_dark*.3),path*fade*.62*smoothstep(.2,.7,noise(vec2(P.x*.03,id*2.3-u_time*.5))));
    float sw=smoothstep(.40,.82,n);
    c=mix(c,mix(u_ink,vec3(.86,.27,.13),path*.6),lines(v,.05+.26*sw,mix(5.,14.,y/D)*u_k)*sw*fade*mix(.12,.86,hush)*mix(.75,1.,path));
  }
  float hz=abs(P.y-u_hy+(noise(vec2(P.x*.018,1.))-.5)*2.2),ww=(.55+.85*noise(vec2(P.x*.010,4.)))*u_k,e=smoothstep(0.,40.,P.x)*smoothstep(0.,30.,u_css.x-P.x);
  c=mix(c,u_ink,(1.-smoothstep(ww-.7/u_dpr,ww+.7/u_dpr,hz))*.92*mix(.35,1.,e));
  o=vec4(c,1.);
}
`;
