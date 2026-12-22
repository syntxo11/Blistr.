/**
 * Optical surfaces rendered in their native local coordinates.
 * Original phase / film / facet implementations + a MIT-licensed
 * port of the operative nodes of Daniel Ilett's CardArtworkHolo graph.
 * Copyright (c) 2024 Daniel Ilett (directional function); see licenses/Daniel-Ilett-MIT.txt.
 * The shader contains no proprietary game code/assets.
 */
export const VERT = `#version 300 es
precision highp float;
out vec2 vUV;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUV=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}
`;

export const FRAG = `#version 300 es
precision highp float;
in vec2 vUV; out vec4 outColor;
uniform sampler2D phaseTex,microTex,spectrumTex,thinFilmTex,ilettRamp,ilettMask,dust,gold,opal;
uniform vec4 uRegion[5],uRim[5];
uniform vec3 uView;
uniform vec2 uSize;
uniform float uAspect,uRadius,uPass,uOpacity,uMask;
const float TAU=6.28318530718;
// Compress highlights in display space before the surfaces are composited.
vec3 shoulder(vec3 c){
 float peak=max(c.r,max(c.g,c.b)),x=max(0.,peak-.68);
 return c*((.68+.29*x/(.29+x))/max(.68,peak));
}
float sat(float x){return clamp(x,0.,1.);}
vec3 sat3(vec3 x){return clamp(x,0.,1.);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float roundBox(vec2 p,vec2 halfSize,float r){vec2 q=abs(p)-halfSize+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float lobe(float ph,float sharp){return pow(max(0.,.5+.5*cos(TAU*ph)),sharp);}
float lineBand(float v,float w){return exp(-v*v/max(.00001,w*w));}
float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453123);}
float phaseAt(vec4 p,int pattern){if(pattern==0)return p.r;if(pattern==1)return p.g;if(pattern==2)return p.b;if(pattern==4)return p.a;return .65*p.g+.35*p.b;}
vec3 rainbow(float t,float saturation){vec3 v=texture(spectrumTex,vec2(fract(t),.5)).rgb;return mix(vec3(lum(v)),v,saturation);}
vec2 dirAt(float t){return vec2(cos(t),sin(t));}
float nearOrEdge(vec2 uv){return smoothstep(.0,.065,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));}
vec2 reflectEnv(vec3 v,vec3 n){vec3 r=reflect(-v,n);return r.xy/max(.35,r.z);}
vec3 metal(vec3 tint,vec2 pos,vec3 v,vec3 n,float roughness,float intensity,float grain,float metallic,float contrast,vec2 d){
  // Analytic area-light environment. Two unequal large soft boxes,
  // a long side strip and a lower dark occluder. No HDRI or saturation trick.
  vec2 refl=reflectEnv(v,n);vec2 p=(pos-.5)*vec2(1.,uAspect);
  float t=dot(p,d)+dot(refl,d)*.69+.18;
  float box1=lineBand(t,.16+roughness*.38);
  float box2=lineBand(dot(p,d.yx*vec2(-1.,1.))-.20+dot(refl,vec2(-.45,.81))*.3,.13+roughness*.22);
  float cut=lineBand(t-.40,.09+roughness*.12);
  float thin=lineBand(t+.23,.012+roughness*.054);
  float brightness=clamp((.55+.46*box1+.23*box2-.28*cut+.24*thin*intensity),.24,1.24);
  vec3 c=tint*mix(.85,brightness,metallic);
  c+=vec3(.45,.49,.52)*(box1*.16+box2*.11+thin*.18)*intensity;
  c+=(grain-.5)*.10;
  return max(vec3(0.),(c-.5)*contrast+.5);
}
// Direct mathematical transcription of the connected directional-foil nodes:
// view dot direction, offset/density, rotating-center dot, sine + saturation,
// sampled mask, noise+hue/ramp, then blend toward a colored reflection.
// Unity position/noise units are calibrated for normalized web card dimensions;
// time offset stays zero for repeatable comparison.
vec4 ilettDirection(vec2 p,vec2 d,vec3 v,float density,float rotationScroll,float offset,float noise,float mask,float hue,float strength){
 vec2 unitPos=(p-.5)*vec2(1.,uAspect);
 vec2 tangentView=v.xy-unitPos*.42;
 float wave=sat(sin((dot(tangentView,d)+offset)*density + dot(v.xy,d)*rotationScroll));
 float coord=fract(noise + wave + hue);
 vec3 spectral=texture(ilettRamp,vec2(coord,.5)).rgb*strength;
 return vec4(spectral,wave*mask);
}
struct Sample {vec3 color;vec3 reflection;float alpha;};
Sample evaluateRegion(vec2 pos,vec4 m[5],float plane){
 if(m[3].z<0.)return Sample(vec3(.16,.18,.20),vec3(0.),0.);
 vec3 tint=m[0].rgb;int mode=int(m[0].w+.5);
 float power=m[1].x,rough=m[1].y,density=m[1].z;
 vec2 direction=dirAt(m[1].w);float delta=m[2].x,grain=m[2].y,hue=m[2].z;
 float thick=m[2].w,satur=m[3].x,glints=m[3].y,opacity=m[3].z,contrast=m[3].w;
 float metalness=m[4].x,scale=m[4].z,angleMask=m[4].w;int pattern=int(m[4].y+.5);
 vec2 viewSlope=uView.xy/max(.58,uView.z);
 vec3 V=normalize(vec3(uView.xy-(pos-.5)*vec2(.25,.25*uAspect),uView.z));
 // Keep the entire footprint in material space, including the normal taps.
 // The samplers extend the relief past the edge without a flat last texel.
 vec2 upos=pos+viewSlope*delta*(plane>0.?-1.:1.);
 vec2 scaled=(upos-.5)*scale+.5;
 vec4 map=texture(phaseTex,scaled),micro=texture(microTex,scaled);
 float surface=pattern==3?micro.r:phaseAt(map,pattern);
 float grainVal=mix(.5,micro.r,grain);
 // Derive an object-local normal from stable scalar relief. Light is not baked.
 vec2 dd=vec2(.0035,.0035);
 float h=surface;
 float dx=(pattern==3?texture(microTex,scaled+vec2(dd.x,0.)).r:phaseAt(texture(phaseTex,scaled+vec2(dd.x,0.)),pattern))-h;
 float dy=(pattern==3?texture(microTex,scaled+vec2(0.,dd.y)).r:phaseAt(texture(phaseTex,scaled+vec2(0.,dd.y)),pattern))-h;
 float bumpAmplitude=pattern==3?.10+grain*.44:1.+grain*5.;
 vec3 N=normalize(vec3(-dx*bumpAmplitude,-dy*bumpAmplitude,1.));
 vec2 R=reflectEnv(V,N);
 float turn=smoothstep(.025,.49,length(uView.xy));
 float ang=mix(1.,.28+.72*turn,angleMask);
 float sharp=mix(26.,4.8,rough);
 vec3 base=metal(tint,pos,V,N,rough,power,grainVal,metalness,contrast,direction);vec3 uncoated=base;
 vec3 spec=vec3(0.);float energy=0.;
 // Specularity moves in tangent coordinates, not with the whole texture.
 float axial=dot(upos-.5,direction)+dot(R,direction)*.59;
 float white=lineBand(axial-.05,.017+rough*.06)*.63;
 float broad=lineBand(axial+.10,.15+rough*.22)*.22;
 if(mode==0){
   energy=white+broad;
   spec=mix(vec3(.84,.95,1.),tint,.22)*(white+broad)*power;
   base+=spec*.32;
 }else if(mode==1||mode==6){
   // Texture is fixed in object space. Only the reflected area light and
   // tangent-space spectral coordinate travel over the foil.
   vec2 d=direction, t=vec2(-d.y,d.x);
   vec2 p=(pos-.5)*vec2(1.,uAspect);
   float drift=dot(viewSlope,d), side=dot(viewSlope,t);
   vec2 uv=fract((pos-.5)*scale+.5);
   float fleck=textureLod(dust,uv,0.).r;
   float cloud=textureLod(dust,uv,3.8).r;
   float relief=mode==6?map.a:surface;
   float a=dot(p,d)-drift*(1.12+delta)+.14+(relief-.5)*.24+(cloud-.2)*.46;
   float b=dot(p,t)-side*1.1-.12;
   float area=lineBand(a,.115+.34*rough)*lineBand(b,.58+rough);
   float gate=lineBand(a+(fleck-.28)*.27,.05+.18*rough)*lineBand(b,.48+rough);
   float facet=mode==6?smoothstep(.22,.74,relief):.45+.55*relief;
   float response=area*(.24+.4*facet)+gate*(.16+1.6*fleck)*facet;
   float phase=.48+a*density*.32+b*.25+hue+side*.68+drift*.43+.12*(relief-.5);
   vec3 tintLight=mode==6?texture(gold,vec2(.5-.48*cos(TAU*phase),.5)).rgb:texture(opal,vec2(fract(phase),.5)).rgb;
   vec3 color=mix(vec3(lum(tintLight)),tintLight,satur);
   energy=response*power*ang;
   spec=mix(color,vec3(1.),.14*gate)*energy;
   base=base*(1.-.33*min(1.,energy))+spec*.74;
 }else if(mode==2){
   float cosTheta=clamp(abs(dot(V,N)),.025,1.);
   float tv=clamp(thick+((pattern==3?map.a:surface)-.5)*.27,0.,1.);
   vec3 ir=texture(thinFilmTex,vec2(tv,cosTheta)).rgb;
   ir=mix(vec3(lum(ir)),ir,satur);
   float weight=(.24+.76*lineBand(axial+.05,.24+rough*.36))*power*ang;
   spec=ir*weight+white*.20;
   energy=weight*.52+white*.14;
   base=mix(base,ir*(.62+.34*metalness)+base*.24,clamp(weight*.68,0.,.83))+vec3(white*.22);
 }else if(mode==3){
   // Fixed per-disc index and mask; circular angular phase makes return reproducible.
   vec4 facets=micro;
   float theta=atan(uView.y,uView.x+.00001)/TAU+.5;
   float idx=fract(.5+turn*(theta-.5)*.68+length(uView.xy)*.63+hue);
   float closeness=abs(fract(facets.g-idx+.5)-.5);
   float hit=(1.-smoothstep(.018+rough*.04,.04+rough*.12,closeness))*facets.b;
   vec3 ir=rainbow(facets.g+hue+idx*.35,satur);
   energy=hit*power*ang;
   spec=(ir*.60+.27)*energy;
   base=base*.79+spec;
 }else if(mode==4){
   float mask=pattern==5?texture(ilettMask,fract(upos*scale)).r:mix(.34,1.,surface);
   vec4 q=ilettDirection(upos,direction,V,density,m[2].w,hue,micro.a,mask,hue,power);
   q.rgb=mix(vec3(lum(q.rgb)),q.rgb,satur);energy=q.a*ang;
   spec=q.rgb*energy;
   base=mix(base,q.rgb,clamp(energy*.80,0.,.90))+vec3(white*.22*power);
 }else if(mode==5){
   float p=dot(upos,direction)*density+surface*.66+dot(viewSlope,direction)*1.55;
   vec2 d2=vec2(-direction.y,direction.x);float q=dot(upos,d2)*density*1.23+map.b*.51+dot(viewSlope,d2)*1.1;
   float a=lobe(p,sharp+7.),b=lobe(q,sharp+7.);energy=(a+b)*.54*power*ang;
   spec=(rainbow(p*.29+hue,satur)*a+rainbow(q*.33+hue+.3,satur)*b)*.46*power*ang+vec3(a*b*.32*power);
   base=base*.88+spec;
 }
 if(pattern==5&&mode!=4){float dots=texture(ilettMask,fract(upos*scale)).r;base=mix(uncoated,base,dots);spec*=dots;energy*=dots;}
 // Sparse seeded, angle-indexed highlights, not per-frame random particles.
 vec2 tile=upos*vec2(13.,19.);vec2 id=floor(tile);vec2 f=fract(tile)-.5;
 float rnd=hash(id+plane*18.);
 f-=vec2(hash(id+4.),hash(id+9.))*.50-.25;
 float flash=lobe(rnd+dot(viewSlope,dirAt(rnd*TAU))*2.6+hue,14.);
 // Subpixel footprint anti-aliasing prevents sparkle flicker at low DPR.
 float aa=max(fwidth(tile.x),fwidth(tile.y));
 float point=max(0.,1.-length(f)/(max(.036,aa*.8)));
 float streak=(lineBand(f.x,max(.009,aa*.29))*exp(-abs(f.y)*15.)+lineBand(f.y,max(.009,aa*.29))*exp(-abs(f.x)*15.))*.42*max(0.,1.-length(f)/.24);
 float spark=(point*1.4+streak)*flash*step(.79,rnd)*glints*ang*(plane<-.5?.24:1.);
 base+=vec3(.82,.94,1.)*spark*.76;
 spec+=vec3(.82,.94,1.)*spark;
 energy+=spark*.65;
 Sample rs;rs.color=shoulder(max(vec3(0.),base));rs.reflection=shoulder(mix(tint*.72,spec/max(.075,energy),.84));rs.alpha=clamp(energy*opacity,0.,.86);
 return rs;
}
void main(){
 vec2 pos=vUV;vec2 q=(pos-.5)*vec2(1.,uAspect);
 float sd=roundBox(q,vec2(.5,.5*uAspect),uRadius);
 float edgeAlpha=1.-smoothstep(-.0018,.0014,sd);
 if(uPass<.5){
   // Mask follows the current Focus frame's rectangular inset (2.9%/2.3%).
   vec2 innerHalf=vec2(.471,.477*uAspect);
   float inner=roundBox(q,innerHalf,max(.016,uRadius-.013));
   float rim=smoothstep(-.0018,.002,inner);
   Sample body,r;
   vec3 c;
   if(rim>.999){r=evaluateRegion(pos,uRim,-1.);c=r.color;}
   else if(rim<.001){body=evaluateRegion(pos,uRegion,0.);c=body.color;}
   else{body=evaluateRegion(pos,uRegion,0.);r=evaluateRegion(pos,uRim,-1.);c=mix(body.color,r.color,rim);}
   float bevel=uRim[3].z<0.?0.:lineBand(sd+.006,.0028)*.64+lineBand(inner-.002,.002)*.35;
   c=mix(c,vec3(.94,.99,1.),bevel);
   c*=1.-lineBand(sd+.001,.0015)*.22;
   outColor=vec4(sat3(c)*edgeAlpha,edgeAlpha);
 }else{
   Sample layer=evaluateRegion(pos,uRegion,uPass);
   float sheetEdge=lineBand(sd+.0035,.0024);
   float falloff=.68+.32*nearOrEdge(pos);
   vec3 c=layer.reflection;
   c=mix(c,vec3(.89,1.,1.),sheetEdge*.32);
   float edgeStrength=sheetEdge*.08*uRegion[3].z;
   float coverage=1.;
   if(uMask>.5&&uMask<1.5){
     // Physical coating patch: two curved tapered ribbons. The geometry mask is
     // stable in the plane; only the reflection within the mask moves with view.
     float path1=pos.x+pos.y*.66-.53-.06*sin(TAU*(pos.y*.97+.11));
     float path2=pos.x+pos.y*.55-1.02+.043*sin(TAU*(pos.y*1.06+.24));
     float w1=.075+.042*sin(3.14159265*pos.y),w2=.065+.072*sin(3.14159265*(pos.y*.9+.05));
     float m1=1.-smoothstep(w1-.018,w1+.008,abs(path1));
     float m2=1.-smoothstep(w2-.014,w2+.007,abs(path2));
     coverage=max(m1,m2);
     float contour=max(lineBand(abs(path1)-w1,.0028),lineBand(abs(path2)-w2,.0028));
     edgeStrength+=contour*.11*uRegion[3].z;
   }else if(uMask>1.5&&uMask<2.5){
     coverage=smoothstep(.26,.43,texture(phaseTex,pos).a);
   }else if(uMask>2.5){coverage=1.-smoothstep(.05,.17,min(min(pos.x,pos.y),min(1.-pos.x,1.-pos.y)));}

   float alpha=clamp(layer.alpha*falloff*.78*coverage+edgeStrength,0.,.72)*edgeAlpha*uOpacity;
   outColor=vec4(c*alpha,alpha);
 }
}`;

// One material pass per depth plane. RGB encodes metal, diffraction and pearl.
// The coating coordinates are affine in UV. Interpolate them from three
// vertices. The mask, falloff, grain and ink blends stay at native resolution.
export const INK_VERT = `#version 300 es
precision highp float;
uniform vec2 tilt;
uniform float aspect, hero;
uniform vec4 strength;
out vec2 vUV, pearlCoord, pattern;
out float metalCoord, bandCoord;
float linearAt(vec2 delta,vec2 size,float deg){
 float a=radians(deg);vec2 dir=vec2(sin(a),-cos(a));
 return .5+dot(delta,dir)/dot(size,abs(dir));
}
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 vUV=vec2(p.x,1.-p.y);
 gl_Position=vec4(p*2.-1.,0.,1.);
 vec2 size=vec2(1.,aspect),big=2.66*size;
 vec2 offset=vec2(dot(tilt,vec2(.72,.45)),dot(tilt,vec2(-.34,.83)))*.26;
 vec2 delta=(vUV-.5)*size;
 float a=radians(dot(tilt,vec2(34.,21.)));
 vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*(delta-vec2(-offset.x,offset.y)*big);
 pattern=strength.w==3.?q/(big.x*.43)+.5:q/big;
 bandCoord=linearAt(q,big,strength.w==3.?138.:strength.w==1.?110.:56.);
 pearlCoord=delta/big-offset.yx+.03;
 if(hero>.5){
  vec2 shift=vec2(dot(tilt,vec2(.52,-.24)),dot(tilt,vec2(.19,.47)));
  vec2 scale=vec2(2.45,1.70);
  vec2 goldDelta=delta+shift*(scale-1.)*size;
  metalCoord=linearAt(goldDelta,size*scale,119.);
 }else metalCoord=linearAt(delta-offset*big,big,126.);
}`;
export const INK = `#version 300 es
precision highp float;
in vec2 vUV, pearlCoord, pattern;
in float metalCoord,bandCoord;
out vec4 outColor;
uniform sampler2D artwork, separation, ramps, dustTex;
uniform vec4 strength;
uniform float hero;
vec4 ramp(float row,float t){
 return texture(ramps,vec2((clamp(t,0.,1.)*1023.+.5)/1024.,(row+.5)/7.));
}
vec4 screenInk(vec4 base,vec4 coat){
 return base+coat-base*coat;
}
vec3 soft(vec3 b,vec3 s){
 vec3 d=mix(((16.*b-12.)*b+4.)*b,sqrt(b),step(.25,b));
 return b+mix((2.*s-1.)*b*(1.-b),(2.*s-1.)*(d-b),step(.5,s));
}
void main(){
 vec4 raw=texture(artwork,vUV);
 vec4 base=vec4(raw.rgb*raw.a,raw.a);
 vec3 mask=texture(separation,vUV).rgb;

 if(hero<.5)base=screenInk(base,ramp(1.,metalCoord)*mask.r*strength.x*.33);
 vec4 prism;
 if(strength.w==3.){
  vec4 band=ramp(6.,bandCoord);
  vec4 grain=texture(dustTex,fract(pattern));
  prism=vec4(grain.rgb*(1.-band.a+band.rgb)*grain.a,grain.a);
 }else if(strength.w==2.)prism=ramp(5.,length(pattern)*1.41421356);
 else prism=ramp(strength.w==1.?4.:2.,bandCoord);
 base=screenInk(base,prism*mask.g*strength.y*.76*mix(.33,.64,hero));
 vec4 pearl=ramp(3.,length(pearlCoord)/(.53*1.41421356))*mask.b*strength.z;
 if(hero>.5){
  base=screenInk(base,pearl*.76);
  vec4 gold=ramp(0.,metalCoord)*mask.r*strength.x;
  base=gold+base*(1.-gold.a);
 }else{
  base.rgb=mix(base.rgb,soft(base.rgb,pearl.rgb/max(pearl.a,.00001)),pearl.a*.33);
 }
 outColor=base;
}`;

export const DOME_VERT = `#version 300 es
precision highp float;
uniform vec4 rects[50];
uniform vec3 view;
out vec2 uv;
flat out vec3 eye;
flat out float amount;
void main(){
 vec4 r=rects[gl_InstanceID];
 vec2 p=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
 float band=r.x<.36?-1.:r.x>.64?1.:0.;
 eye=normalize(view-vec3(band*.115,0.,0.));
 amount=r.z<0.?.18:1.;
 uv=p*2.-1.;
 vec2 xy=r.xy+uv*abs(r.zw)*.5;
 gl_Position=vec4((xy*2.-1.)*vec2(1.,-1.),0.,1.);
}`;
export const DOME = `#version 300 es
precision highp float;
in vec2 uv;
flat in vec3 eye;
flat in float amount;
out vec4 outColor;
uniform vec4 profile;
float beam(vec2 p){return exp(-min(8.,dot(p,p)));}
void main(){
 float power=profile.x,aspect=profile.y;
 vec2 a=abs(uv);
 float r=pow(pow(a.x,power)+pow(a.y,power),1./power);
 if(r>=1.)discard;
 float slope=.64*r/pow(max(.075,1.-r*r),.35);
 vec2 grad=sign(uv)*pow(a/max(.0001,r),vec2(power-1.))*slope*min(vec2(1.),vec2(1./aspect,aspect));
 vec3 n=normalize(vec3(grad,1.));
 float nv=clamp(dot(n,eye),0.,1.);
 vec3 ref=2.*nv*n-eye;
 vec2 k=ref.xy+vec2(.48,.60),f=ref.xy-vec2(.64,.27);
 float mainLight=beam(mat2(.89,.46,-.46,.89)*k/vec2(.145,.51));
 float fill=beam(mat2(.91,.41,.41,-.91)*f/vec2(.11,.37));
 vec2 arcDir=normalize(vec2(-.47,-.76)+eye.xy*vec2(1.26,1.37));
 float angle=dot(n.xy,arcDir)/max(.001,length(n.xy));
 float arc=beam(vec2((1.-angle)/.245,0.)),bounce=beam(vec2((1.+angle)/.43,0.));
 float lip=smoothstep(.77,.87,r)*(1.-smoothstep(.923,.987,r));
 float h=clamp(profile.z*(clamp((ref.z+.35)*1.65,0.,1.)*(.94*mainLight+.39*fill)+lip*(.77*arc+.29*bounce)),0.,1.);
 float roll=smoothstep(.64,.96,r);
 float c=profile.w*roll*clamp(.12+1.8*(1.-nv),0.,1.)*(.11+.43*arc+.62*bounce);
 float path=2.*1.46*(433.+28.*roll+48.*n.x-22.*n.y)*sqrt(1.-(1.-nv*nv)/(1.46*1.46));
 vec3 film=vec3(.68,.71,.77)+vec3(.28,.27,.22)*cos(6.28318530718*path/vec3(630.,535.,460.));
 vec3 spec=vec3(1.-.045*bounce,.986,.968+.031*bounce);
 float alpha=h+c*(1.-h);
 vec3 tint=mix(spec,film,c*(1.-h)/max(.00001,alpha));
 float opacity=clamp(alpha*(1.-smoothstep(.955,1.,r)),0.,1.)*amount;
 outColor=vec4(tint*opacity,opacity);
}`;
