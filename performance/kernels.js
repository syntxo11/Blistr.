// All material equations, ramps and normals come from the shipping Blistr shaders.
// Fail visibly if a new upstream shader no longer matches the substitutions.
import { VERT, FRAG, INK_VERT, INK, DOME_VERT, DOME } from '../engine/shaders.js';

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
  color=vec4(mix(vec3(96.,107.,116.),vec3(191.,216.,191.),shine)/255.,1.)*(a*mask.a*dot(mask.rgb,vec3(.2126,.7152,.0722)));
 }
}`,
];

export const pockets = [
  `#version 300 es
precision highp float;
uniform vec4 cells[12]; // centre, tear progress, band
uniform vec2 span;
uniform bool highlights;
out vec2 uv;
flat out float amount;
flat out vec2 tile;
void main(){
 int i=gl_InstanceID;
 vec4 c=cells[i];
 uv=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
 float scale=highlights?mix(.988,.93,c.z):1.;
 vec2 center=c.xy+(uv-.5)*span*scale;
 gl_Position=vec4((center*2.-1.)*vec2(1.,-1.),0.,1.);
 amount=c.z;
 tile=highlights?vec2(c.w,0.):vec2(float((i+1)%4),float((i+1)/4));
}`,
  `#version 300 es
precision highp float;
uniform bool highlights;
uniform sampler2D atlas;
in vec2 uv;
flat in vec2 tile;
flat in float amount;
out vec4 color;
void main(){
 if(highlights){
  color=texture(atlas,vec2((tile.x+uv.x)/3.,1.-uv.y))*mix(1.,.18,amount);
 }else{
  vec2 st=clamp(uv,.004,.996)*.25;
  vec4 solid=texture(atlas,st);
  color=amount==0.?solid:mix(solid,texture(atlas,tile*.25+st),amount);
 }
}`,
];

// Draw only moving pockets, four premultiplied layers each. The ordinary
// rotation path still draws the original intact/pressed plate in one sample.
export const movingPockets = [
  `#version 300 es
precision highp float;
uniform vec4 poses[36];
uniform vec2 span;
out vec2 uv;
flat out float opacity;
void main(){
 int k=gl_InstanceID/4*3;
 int layer=gl_InstanceID%4;
 vec4 anchor=poses[k],pillTear=poses[k+1],cover=poses[k+2];
 float cell=layer==0?0.:layer==1?anchor.z:layer==2?13.:14.;
 vec2 state=layer==0?vec2(1.):layer==1?pillTear.zw:layer==2?pillTear.xy:cover.xy;
 vec2 p=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
 vec2 center=anchor.xy+(p-.5)*span*state.x;
 gl_Position=vec4((center*2.-1.)*vec2(1.,-1.),0.,1.);
 uv=(vec2(mod(cell,4.),floor(cell*.25))+p)*.25;
 opacity=state.y;
}`,
  `#version 300 es
precision highp float;
uniform sampler2D atlas;
in vec2 uv;
flat in float opacity;
out vec4 color;
void main(){color=texture(atlas,uv)*opacity;}`,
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
