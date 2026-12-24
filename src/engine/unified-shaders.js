// All material equations, ramps and normals come from the shipping Blistr shaders.
// Fail visibly if a new upstream shader no longer matches the substitutions.
import { VERT, FRAG, INK_VERT, INK, DOME_VERT, DOME } from './shaders.js';

function replace(src, token, insertion) {
  if (!src.includes(token)) throw Error('Incompatible Blistr shader: ' + token);
  return src.replace(token, insertion);
}

export const field = [
  VERT,
  replace(
    replace(FRAG, 'uniform float uAspect', 'uniform bool covered;\nuniform float uAspect'),
    'float rim=smoothstep(-.0018,.002,inner);',
    `
  // Only for the fully opaque Hinode sky. Leave room for maximum parallax.
  if(covered && inner < -.025){outColor=vec4(.6,.6,.6,1.);return;}
  float rim=smoothstep(-.0018,.002,inner);`,
  ),
];

// The studio is fully dynamic. Here each specimen has fixed materials,
// so compile away the other coating branches once before the drag starts.
export function coating(s, pass) {
  const mat = s[['field', 'rear', 'front'][pass]],
    rim = s.rim;
  const literal = (k) =>
    pass || mat[k] === rim[k] ? String(mat[k]) : '(plane<-.5?' + rim[k] + ':' + mat[k] + ')';
  let src = replace(
    field[1],
    'uniform float uAspect,uRadius,uPass,uOpacity,uMask;',
    'uniform float uAspect,uRadius; const float uPass=' +
      pass +
      '.0,uOpacity=1.,uMask=' +
      Number(mat.mask || 0).toFixed(2) +
      ';',
  );
  src = replace(src, 'int mode=int(m[0].w+.5);', 'int mode=' + literal('kind') + ';');
  src = replace(src, 'int pattern=int(m[4].y+.5);', 'int pattern=' + literal('pattern') + ';');
  // The original gate is step(.79,rnd). Avoid evaluating the inactive
  // glint shape in other cells. Derivatives must stay outside the branch.
  src = replace(
    src,
    'f-=vec2(hash(id+4.)',
    'float spark=0.; float pixel=max(fwidth(tile.x),fwidth(tile.y)); if(rnd>=.79){ f-=vec2(hash(id+4.)',
  );
  src = replace(src, 'float aa=max(fwidth(tile.x),fwidth(tile.y));', 'float aa=pixel;');
  src = replace(src, 'float spark=(point', 'spark=(point');
  src = replace(src, 'base+=vec3(.82,.94,1.)*spark', '} base+=vec3(.82,.94,1.)*spark');
  return [field[0], src];
}

// Translate in the vertex shader, not in an integer viewport. This preserves
// fractional-pixel motion of the gold contours when the tilt changes slowly.
function plane(src) {
  src = replace(src, 'void main(){', 'uniform vec4 place;\nvoid main(){');
  src = replace(
    src,
    'float((gl_VertexID<<1)&2),float(gl_VertexID&2)',
    'float(gl_VertexID&1),float(gl_VertexID>>1)',
  );
  return replace(
    src,
    'gl_Position=vec4(p*2.-1.,0.,1.);',
    'gl_Position=vec4(place.xy+(p*2.-1.)*place.zw,0.,1.);',
  );
}

export const shapedDomes = [DOME_VERT, DOME];
export const domes = [
  DOME_VERT,
  replace(
    replace(DOME, 'float r=pow(pow(a.x,power)+pow(a.y,power),1./power);', 'float r=length(uv);'),
    'sign(uv)*pow(a/max(.0001,r),vec2(power-1.))',
    'uv/max(.0001,r)',
  ),
];

const coordinates = `
uniform vec4 crop;
out vec2 localUV;
`;
const edge = `
uniform vec3 clipBox;
float coverage(vec2 uv) {
  if (clipBox.z<=0.) return 1.;
  vec2 q=(abs(uv-.5)-.5)*clipBox.xy+clipBox.z;
  return 1.-smoothstep(-.5,.5,length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-clipBox.z);
}
`;
let inkFrag = replace(
  INK,
  'out vec4 outColor;',
  `in vec2 localUV; out vec4 outColor;
uniform float alphaScale;
` + edge,
);
inkFrag = replace(
  inkFrag,
  'vec3 mask=texture(separation,vUV).rgb;',
  `vec3 mask=texture(separation,vUV).rgb;
  if(hero>.5 && raw.a==0. && all(equal(mask,vec3(0.)))){ outColor=vec4(0.);return; }`,
);
export const ink = [
  replace(
    replace(plane(INK_VERT), 'uniform vec2 tilt;', coordinates + 'uniform vec2 tilt;'),
    'vUV=vec2(p.x,1.-p.y);',
    'localUV=vec2(p.x,1.-p.y); vUV=localUV*crop.zw+crop.xy;',
  ),
  replace(inkFrag, 'outColor=base;', 'outColor=base*(alphaScale*coverage(localUV));'),
];

// FBOs use bottom-up UV. Images and measured DOM coordinates use top-down UV.
export const overlay = [
  plane(VERT),
  `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 color;
uniform sampler2D source;
uniform int effect;
uniform vec4 crop;
uniform float position;
uniform vec3 inkDark, inkLight;
uniform float engravingOpacity;
` +
    edge +
    `
void main(){
 if(effect==0){color=texture(source,vec2(vUV.x,1.-vUV.y));return;}
 float a=coverage(vUV);
 if(effect==1){
  vec2 p=crop.xy+vUV*crop.zw;
  float shadow=texture(source,p).r*.5*a;
  color=vec4(vec3(16.,6.,35.)/255.,1.)*shadow;
 }else{
  vec2 d=vec2(sin(radians(123.)),-cos(radians(123.)));
  vec2 s=clipBox.xy*vec2(2.8,2.);
  vec2 p=clipBox.xy*(vUV-.5)+vec2((position-.5)*1.8*clipBox.x,0.);
  float t=.5+dot(p,d)/dot(s,abs(d));
  float shine=clamp(min((t-.34)/.15,(.66-t)/.17),0.,1.);
  vec4 mask=texture(source,vUV);
  color=vec4(mix(inkDark,inkLight,shine),1.)*(a*engravingOpacity*mask.a*dot(mask.rgb,vec3(.2126,.7152,.0722)));
 }
}`,
];

// Six tiles from the CSS template. Blend the two pigment endpoints once when
// the size class or style changes. Normal rotation samples a single intact tile.
export const prepare = [
  VERT,
  `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D templateTex;
uniform vec3 pillTint, wellTint;
uniform float plastic;
out vec4 color;
vec4 samplePart(int id, vec2 st) {
 if (any(greaterThan(abs(st-.5),vec2(.5))))return vec4(0.);
 return texture(templateTex,(vec2(id%3,id/3)+clamp(st,.002,.998))/vec2(3.,2.));
}
vec4 tint(int id,vec2 st,vec3 c){
 vec4 a=samplePart(id,st),b=samplePart(id+1,st);
 return vec4(mix(a.rgb,b.rgb,c),a.a);
}
vec4 over(vec4 x, vec4 y){return x+y*(1.-x.a);}
void main(){
 vec2 uv=vec2(vUV.x,1.-vUV.y)*vec2(3.,2.);
 int tile=int(uv.x)+3*int(uv.y);
 vec2 p=fract(uv);
 vec4 well=tint(0,p,wellTint);
 vec4 pill=tint(2,p,pillTint);
 vec4 silver=samplePart(5,p);
 if(tile==0)color=over(samplePart(4,(p-.5)/.988+.5)*plastic,over(pill,well));
 else if(tile==1)color=well;
 else if(tile==2)color=pill;
 else if(tile==3)color=samplePart(4,p);
 else if(tile==4)color=silver;
 else color=over(silver,well);
}`,
];

// The exact eight silhouettes are drawn once from Focus SVG. Rotation is
// applied in physical space before mapping to the narrow or wide tear tile.
const lens = `
uniform sampler2D atlas, cuts;
uniform vec2 cutSpan;
flat in vec4 fold;
vec4 part(int i,vec2 p){
 return texture(atlas,(vec2(i%3,i/3)+clamp(p,.004,.996))/vec2(3.,2.));
}
vec4 tear(vec2 p,vec4 back){
 vec2 q=mat2(fold.x,-fold.y,fold.y,fold.x)*(p-.5)/cutSpan+.5;
 vec4 ink=texture(cuts,(clamp(q,.003,.997)+fold.zw)/vec2(4.,2.));
 float inside=step(max(abs(q.x-.5),abs(q.y-.5)),.5);
 ink*=inside*part(4,p).a;
 return ink+back*(1.-ink.a);
}
`;
export const pockets = [
  `#version 300 es
precision highp float;
uniform vec4 cells[20],folds[20];
uniform vec2 span;
uniform bool highlights;
out vec2 uv;
flat out float amount, band;
flat out vec4 fold;
void main(){
 int i=gl_InstanceID;
 vec4 c=cells[i];
 uv=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
 float scale=highlights?mix(.988,.93,c.z):1.;
 vec2 center=c.xy+(uv-.5)*span*scale;
 gl_Position=vec4((center*2.-1.)*vec2(1.,-1.),0.,1.);
 amount=c.z;
 band=c.w;
 fold=folds[i];
}`,
  `#version 300 es
precision highp float;
uniform bool highlights;
uniform float plastic;
in vec2 uv;
flat in float band, amount;
out vec4 color;
` +
    lens +
    `
void main(){
 if(highlights){
  color=texture(atlas,vec2((band+clamp(uv.x,.002,.998))/3.,1.-uv.y))*mix(1.,.18,amount);
 }else if(amount==0.){
  color=part(0,uv);
 }else{
  vec4 base=tear(uv,part(5,uv));
  vec4 film=part(3,(uv-.5)/.93+.5)*(.23*plastic);
  color=film+base*(1.-film.a);
 }
}`,
];

// One batch for every moving cell, independent of its shape and dose index.
export const movingPockets = [
  `#version 300 es
precision highp float;
precision highp int;
uniform vec4 poses[60],folds[20];
uniform vec2 span;
out vec2 uv;
flat out float opacity;
flat out int layer;
flat out vec4 fold;
void main(){
 int k=gl_InstanceID/4*3;
 layer=gl_InstanceID%4;
 vec4 anchor=poses[k],pillTear=poses[k+1],cover=poses[k+2];
 vec2 state=layer==0?vec2(1.):layer==1?pillTear.zw:layer==2?pillTear.xy:cover.xy;
 uv=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
 vec2 center=anchor.xy+(uv-.5)*span*state.x;
 gl_Position=vec4((center*2.-1.)*vec2(1.,-1.),0.,1.);
 opacity=state.y;
 fold=folds[int(anchor.z)];
}`,
  `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
flat in float opacity;
flat in int layer;
out vec4 color;
` +
    lens +
    `
void main(){
 vec4 tile=layer==1?tear(uv,part(4,uv)):part(layer==0?1:layer,uv);
 color=tile*opacity;
}`,
];

// Same transform, phase and opacity curve as the original 28 SVG fragments.
export const sparks = [
  `#version 300 es
precision highp float;
uniform vec4 place;
out vec2 uv,localUV;
flat out float light;
uniform vec4 motion;
void main(){
 int i=gl_InstanceID;
 float f=float(i);
 vec2 p=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
 vec2 center=vec2(float(i%4<2?7+((i*47)%54):28+((i*107)%259)),float(18+((i*79)%417)));
 uv=(vec2(i%7,i/7)+p)/vec2(7.,4.);
 localUV=(center+56.*(p-.5))/vec2(320.,450.)+motion.zw;
 gl_Position=vec4(place.xy+(localUV*2.-1.)*vec2(1.,-1.)*place.zw,0.,1.);
 float c=.5+.5*cos(f*6.37+f*f*.053+dot(motion.xy,vec2(4.2,-3.7))*(1.+float(i%4)*.3));
 float t=c*c*c;
 light=round((.13+.87*t*t)*100.)*.01;
}`,
  `#version 300 es
precision highp float;
in vec2 uv,localUV;
flat in float light;
uniform sampler2D atlas;
uniform float opacity;
out vec4 color;
` +
    edge +
    `
void main(){color=texture(atlas,uv)*(light*opacity*coverage(localUV));}`,
];
