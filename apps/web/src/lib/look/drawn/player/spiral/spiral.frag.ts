/**
 * The mark, drawn as a recording is heard: the line winds out from the middle
 * over the whole length, glowing where it is now and cooling behind.
 *
 * u_css, u_dpr  the box in CSS pixels, and the screen's own pixels to one
 * u_field       the mark as a map (`./field`); u_eye: its middle in there
 * u_mk          the mark in the box: x, y and width; u_now: where the pen is
 * u_words       the box the words are in: the rings are quiet behind them
 * u_p, u_on     how far, and whether it plays; u_whole: it has ended
 * u_hint        where a press would take it, or less than nothing
 */
export const SPIRAL_FRAG = `#version 300 es
precision highp float;out vec4 o;
uniform sampler2D u_field;uniform vec2 u_css,u_eye;uniform vec3 u_mk;uniform vec2 u_now;uniform vec4 u_words;uniform float u_dpr,u_time,u_p,u_on,u_hint,u_whole,u_breath;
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
const vec3 DEEP=vec3(.102,.012,.016),LOW=vec3(.392,.070,.078),RED=vec3(.812,.118,.110),EMBER=vec3(.957,.545,.215),CREAM=vec3(1.,.905,.735);
float ink(float v,float w){float p=.75/u_dpr;return smoothstep(w+p,w-p,abs(v))*min(1.,w/.32);}
vec3 F(vec2 u){vec2 q=clamp(u,.003,.997);vec3 f=textureLod(u_field,q,0.).rgb;f.r+=length(u-q);return f;}
void main(){
  vec2 P=vec2(gl_FragCoord.x,u_css.y*u_dpr-gl_FragCoord.y)/u_dpr,q=P-u_mk.xy;float S=u_mk.z,R=length(q)/S;
  vec2 u=u_eye+q*vec2(1,-1)/S;
  /* the room: rings going out from the mark, wider and fainter, like the ones on every MARROW page. A breath goes out through them. */
  vec2 w=vec2(noise(P*.0061),noise(P*.0061+9.))-.5;float r=length(q+w*52.*smoothstep(.36,1.3,R))/S,ph=r*S/19.-u_time*.05*u_on;
  vec2 dir=q/max(length(q),.001); /* which way round, as a direction: an angle would jump from one end to the other at the left, and the rings would break there */
  float n=floor(ph),br=exp(-pow((r-.34-u_breath*1.5)*3.6,2.))*u_on,thin=(.34+.5*noise(dir*5.+vec2(n*3.7,n*5.3)))*(1.+.8*br);
  float ring=ink((fract(ph)-.5)*19.,thin)*smoothstep(.385,.47,r)*exp(-max(0.,r-.42)*1.25)*smoothstep(.16,.42,noise(dir*2.2+vec2(n*.7,n*1.9+u_time*.02)));
  vec2 wq=max(abs(P-u_words.xy)-u_words.zw,0.);ring*=mix(.26,1.,smoothstep(0.,130.,length(wq))); /* quiet behind the words */
  vec3 c=DEEP*(1.+.35*exp(-R*R*3.)*(.6+.4*u_p));c=mix(c,mix(LOW,vec3(.66,.16,.09),br),ring*(.62+.38*br));
  /* the line */
  if(max(abs(u.x-.5),abs(u.y-.5))<.5){
    vec3 f=F(u);float a=f.g,d=(f.r+(noise(u*70.)-.5)*.0022)*S,hw=max(f.b*S,1.),in_=-d,gap=3.1;
    float k=in_/gap,id=floor(k),wt=(.44+.62*noise(vec2(a*110.,id*7.3)))*mix(1.25,.8,clamp(in_/hw,0.,1.));
    float hatch=max(ink((fract(k)-.5)*gap,wt),ink(in_-.9,.85))*step(-.6,in_),gone=smoothstep(.12,.30,noise(vec2(a*46.,id*3.1+1.7)));
    float edge=u_p+(noise(vec2(id*3.,a*60.))-.5)*.006,done=smoothstep(edge+.0025,edge-.0025,a),age=max(0.,u_p-a);
    float now=exp(-age*26.)*done*(1.-u_whole),body=smoothstep(.8,-.8,d);
    c=mix(c,LOW,hatch*mix(1.,gone,.75)*.74*(1.-done));                              /* still to come: a faint drawing of where it will go */
    vec3 hot=mix(RED,mix(EMBER,CREAM,smoothstep(.45,1.,now)),smoothstep(.02,.75,now));
    hot=mix(hot,mix(RED,EMBER,.5+.4*sin(R*15.-u_time*.7)),u_whole*.8);             /* when it ends the whole mark is warm */
    c=mix(c,hot,done*max(body*.55,hatch*mix(1.,gone,.35)));
    if(u_hint>=0.){float h=exp(-pow((a-u_hint)*330.,2.));c=mix(c,CREAM,h*smoothstep(1.5,-1.5,d));}
  }
  float far=length(P-u_now),lit=(.5+.5*u_on)*(1.-u_whole)*step(.0005,u_p);c+=EMBER*lit*(.34*exp(-far*far/(S*S*.0011))+.17*exp(-far/(S*.075))); /* light round the place it has got to */
  c+=(hash(gl_FragCoord.xy)-.5)*.008;o=vec4(c,1.);
}`;
