"""Offline GLES3 shader compile + render tests using Mesa EGL, not a browser.
Readback/glFinish is ONLY in this test, never in the interactive render path.
Requires libEGL and libGLESv2, Pillow, NumPy. Output is QA evidence, not iPhone performance.
"""
import os, ctypes as C, re, sys, json, subprocess, time
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
ROOT=Path(__file__).resolve().parents[1];OUT=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'qa-output';OUT.mkdir(exist_ok=True,parents=True)
os.environ.setdefault('EGL_PLATFORM','surfaceless')
egl=C.CDLL('libEGL.so.1');gl=C.CDLL('libGLESv2.so.2')
I=C.c_int;U=C.c_uint;F=C.c_float;P=C.c_void_p;B=C.c_ubyte
def fn(lib,n,restype,args):
 f=getattr(lib,n);f.restype=restype;f.argtypes=args;return f
def arr(seq):return (I*len(seq))(*seq)
getdisplay=fn(egl,'eglGetDisplay',P,[P]);init=fn(egl,'eglInitialize',U,[P,C.POINTER(I),C.POINTER(I)])
d=getdisplay(None);major=I();minor=I();assert init(d,C.byref(major),C.byref(minor)),hex(egl.eglGetError())
assert fn(egl,'eglBindAPI',U,[U])(0x30A0)
conf=P();num=I()
attrs=arr([0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038])
assert fn(egl,'eglChooseConfig',U,[P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I)])(d,attrs,C.byref(conf),1,C.byref(num)) and num.value>0
W,H=360,504
surf=fn(egl,'eglCreatePbufferSurface',P,[P,P,C.POINTER(I)])(d,conf,arr([0x3057,W,0x3056,H,0x3038]))
ctx=fn(egl,'eglCreateContext',P,[P,P,P,C.POINTER(I)])(d,conf,None,arr([0x3098,3,0x3038]))
assert surf and ctx and fn(egl,'eglMakeCurrent',U,[P,P,P,P])(d,surf,surf,ctx),hex(egl.eglGetError())
getstr=fn(gl,'glGetString',C.c_char_p,[U])
renderer=getstr(0x1F01).decode();version=getstr(0x1F02).decode()
print('GL',version,'renderer:',renderer,flush=True)
create=fn(gl,'glCreateShader',U,[U]);src=fn(gl,'glShaderSource',None,[U,I,C.POINTER(C.c_char_p),C.POINTER(I)]);compile=fn(gl,'glCompileShader',None,[U]);getiv=fn(gl,'glGetShaderiv',None,[U,U,C.POINTER(I)]);log=fn(gl,'glGetShaderInfoLog',None,[U,I,C.POINTER(I),C.c_char_p])
f=ROOT/'src/engine/shaders.js';code=f.read_text()
sh=[]
for name,typ in [('VERT',0x8B31),('FRAG',0x8B30)]:
 text=re.search(r'export const '+name+r'\s*=\s*`(.*?)`;',code,re.S).group(1).encode()
 s=create(typ);txt=C.c_char_p(text);src(s,1,C.byref(txt),None);compile(s);ok=I();getiv(s,0x8B81,C.byref(ok))
 if not ok.value:
  buf=C.create_string_buffer(12000);log(s,len(buf),None,buf);raise RuntimeError(buf.value.decode())
 sh.append(s)
p=fn(gl,'glCreateProgram',U,[])();attach=fn(gl,'glAttachShader',None,[U,U]);[attach(p,s) for s in sh];fn(gl,'glLinkProgram',None,[U])(p)
getpiv=fn(gl,'glGetProgramiv',None,[U,U,C.POINTER(I)]);ok=I();getpiv(p,0x8B82,C.byref(ok))
if not ok.value:
 buf=C.create_string_buffer(12000);fn(gl,'glGetProgramInfoLog',None,[U,I,P,C.c_char_p])(p,len(buf),None,buf);raise RuntimeError(buf.value.decode())
fn(gl,'glUseProgram',None,[U])(p)
vao=U();fn(gl,'glGenVertexArrays',None,[I,C.POINTER(U)])(1,C.byref(vao));fn(gl,'glBindVertexArray',None,[U])(vao)
uni=fn(gl,'glGetUniformLocation',I,[U,C.c_char_p]);u1i=fn(gl,'glUniform1i',None,[I,I]);u1f=fn(gl,'glUniform1f',None,[I,F]);u3=fn(gl,'glUniform3fv',None,[I,I,C.POINTER(F)]);u4=fn(gl,'glUniform4fv',None,[I,I,C.POINTER(F)])
loc={n:uni(p,n.encode()) for n in ['uRegion[0]','uRim[0]','uView','uAspect','uRadius','uPass','uOpacity','uMask','phaseTex','microTex','spectrumTex','thinFilmTex','ilettRamp','ilettMask','dust','gold','opal']}
tx=ROOT/'src/assets';names=['phase-map','micro-map','spectrum','thin-film-lut','ilett-ramp','ilett-mask','goellner/glitter','Gradient-2','Gradient-3'];samplers=['phaseTex','microTex','spectrumTex','thinFilmTex','ilettRamp','ilettMask','dust','gold','opal']
gen=fn(gl,'glGenTextures',None,[I,C.POINTER(U)]);act=fn(gl,'glActiveTexture',None,[U]);bind=fn(gl,'glBindTexture',None,[U,U]);tex=fn(gl,'glTexImage2D',None,[U,I,I,I,I,I,U,U,P]);tp=fn(gl,'glTexParameteri',None,[U,U,I])
for i,name in enumerate(names):
 if (tx/(name+'.rgba')).exists():data=(tx/(name+'.rgba')).read_bytes();w,h=512,768
 else:
  im=Image.open(tx/(name+'.png')).convert('RGBA');w,h=im.size;data=im.tobytes()
 b=C.create_string_buffer(data);obj=U();gen(1,C.byref(obj));act(0x84C0+i);bind(0x0DE1,obj)
 tex(0x0DE1,0,0x1908,w,h,0,0x1908,0x1401,C.cast(b,P))
 wrap={'phase-map':0x8370,'micro-map':0x2901}.get(name,0x812F) # mirrored / repeat / clamp
 for k,v in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,wrap),(0x2803,wrap)]:tp(0x0DE1,k,v)
 if i<2 or i==6:fn(gl,'glGenerateMipmap',None,[U])(0x0DE1);tp(0x0DE1,0x2801,0x2703)
 u1i(loc[samplers[i]],i)
viewport=fn(gl,'glViewport',None,[I,I,I,I]);draw=fn(gl,'glDrawArrays',None,[U,I,I]);finish=fn(gl,'glFinish',None,[]);read=fn(gl,'glReadPixels',None,[I,I,I,I,U,U,P])
u1f(loc['uAspect'],H/W);u1f(loc['uOpacity'],1)
poses=[[0,0],[0,-24],[0,24],[-22,0],[22,0],[-18,23],[23,26],[-23,-26],[23,-26],[-23,26]]
# Import the real versioned JS material data; avoid a second test implementation.
j=subprocess.check_output(['node','--input-type=module','-e',f"import {{PRESETS,sanitizeStyle,packed,viewVector}} from './src/engine/materials.js'; await import('./src/engine/vault.js'); const p=PRESETS.map(s=>{{s=sanitizeStyle(s);return {{art:s.art,coats:s.artLayers,name:s.name,masks:Object.fromEntries(['rim','field','rear','front'].map(r=>[r,s[r].mask])),regions:Object.fromEntries(['rim','field','rear','front'].map(r=>[r,[...packed(s[r])]])),views:{json.dumps(poses)}.map(([x,y])=>viewVector(x,y,s.optics.viewClamp))}}}});console.log(JSON.stringify(p));"],cwd=ROOT)
presets=json.loads(j)
def render(pr,view,layer,readback=True,w=W,h=H):
 u3(loc['uView'],1,(F*3)(*view));u4(loc['uRegion[0]'],5,(F*20)(*pr['regions'][['field','rear','front'][layer]]));u4(loc['uRim[0]'],5,(F*20)(*pr['regions']['rim']))
 u1f(loc['uPass'],layer);u1f(loc['uMask'],pr['masks'][['field','rear','front'][layer]]);u1f(loc['uRadius'],(20 if layer==0 else 14)/w);u1f(loc['uAspect'],h/w)
 viewport(0,0,w,h);draw(4,0,3);finish()
 if not readback:return
 data=(B*(w*h*4))();read(0,0,w,h,0x1908,0x1401,C.cast(data,P))
 return Image.frombytes('RGBa',(w,h),bytes(data)).convert('RGBA').transpose(Image.Transpose.FLIP_TOP_BOTTOM)
# A clamped texel stretches the high-frequency grain into the same scanline
# across the horizontal rim. Test the actual rendered pixels, not shader text.
hana=next(pr for pr in presets if pr['name']=='Hanami')
for j,(x,y) in enumerate(poses):
 if abs(x)!=23 or abs(y)!=26:continue
 pixels=np.asarray(render(hana,hana['views'][j],0),dtype=float)
 strip=pixels[-10:-4] if x>0 else pixels[4:10]
 detail=np.diff(strip[:,32:-32,:3],axis=1)
 correlation=np.corrcoef(detail[:-1].ravel(),detail[1:].ravel())[0,1]
 assert abs(correlation)<.8,('stretched rim',x,y,correlation)
print('Hanami: 4 diagonal rim checks passed')

foil=p
for pr in presets:
 for layer in range(3): render(pr,pr['views'][0],layer,False)
print('Foil draws',3*len(presets))
sh=[]
for name,typ in [('INK_VERT',0x8B31),('INK',0x8B30)]:
 text=re.search(r'export const '+name+r'\s*=\s*`(.*?)`;',code,re.S).group(1).encode()
 s=create(typ);txt=C.c_char_p(text);src(s,1,C.byref(txt),None);compile(s);ok=I();getiv(s,0x8B81,C.byref(ok))
 if not ok.value:
  buf=C.create_string_buffer(12000);log(s,len(buf),None,buf);raise RuntimeError(buf.value.decode())
 sh.append(s)
p=fn(gl,'glCreateProgram',U,[])();attach=fn(gl,'glAttachShader',None,[U,U]);[attach(p,s) for s in sh];fn(gl,'glLinkProgram',None,[U])(p)
getpiv=fn(gl,'glGetProgramiv',None,[U,U,C.POINTER(I)]);ok=I();getpiv(p,0x8B82,C.byref(ok))
if not ok.value:
 buf=C.create_string_buffer(12000);fn(gl,'glGetProgramInfoLog',None,[U,I,P,C.c_char_p])(p,len(buf),None,buf);raise RuntimeError(buf.value.decode())
fn(gl,'glUseProgram',None,[U])(p)
vao=U();fn(gl,'glGenVertexArrays',None,[I,C.POINTER(U)])(1,C.byref(vao));fn(gl,'glBindVertexArray',None,[U])(vao)
ink=p
u2=fn(gl,'glUniform2f',None,[I,F,F])
for name,i in [('artwork',9),('separation',10),('ramps',11),('dustTex',6)]:
 u1i(uni(p,name.encode()),i)
u1f(uni(p,b'aspect'),H/W)
textures={}
def load(i,file):
 im=Image.open(tx/file).convert('RGBA')
 if i not in textures:
  textures[i]=U();gen(1,C.byref(textures[i]))
 act(0x84C0+i);bind(0x0DE1,textures[i])
 b=C.create_string_buffer(im.tobytes());tex(0x0DE1,0,0x1908,*im.size,0,0x1908,0x1401,C.cast(b,P))
 for k,v in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,0x812F),(0x2803,0x812F)]:tp(0x0DE1,k,v)
load(11,'masks/coatings.png')
n=0;sheet=Image.new('RGB',(3*150,sum(bool(pr['art']) for pr in presets)*210))
for pr in presets:
 if not pr['art']:continue
 a=pr['coats']
 u4(uni(p,b'strength'),1,(F*4)(*[a[k] for k in ('metal','prism','pearl','finish')]))
 results=[]
 for hero,part in enumerate(['sky','front']):
  key=pr['art']+'-'+part
  load(9,'art/'+key+'.webp');load(10,'masks/'+key+'.png')
  u1f(uni(p,b'hero'),hero)
  frames=[]
  for x,y in poses:
   u2(uni(p,b'tilt'),y/26,-x/23);viewport(0,0,W,H);draw(4,0,3)
   data=(B*(W*H*4))();read(0,0,W,H,0x1908,0x1401,C.cast(data,P))
   assert fn(gl,'glGetError',U,[])()==0
   frames.append(Image.frombytes('RGBa',(W,H),bytes(data)).convert('RGBA').transpose(Image.Transpose.FLIP_TOP_BOTTOM))
  assert len(set(f.tobytes() for f in frames))>1,key
  results.append(frames)
 for i in range(3):
  b=results[0][i].copy();b.alpha_composite(results[1][i]);sheet.paste(b.resize((150,210)),(i*150,n*210))
 n+=1
sheet.save(OUT/'art.png')
print('Art draws',n*2*len(poses))
# A solid separation exposes the complete gold ramp. A wrapped X/Y
# coordinate creates a large step, even where the real print is transparent.
act(0x84C0+10);bind(0x0DE1,textures[10])
red=(B*4)(255,0,0,255)
tex(0x0DE1,0,0x1908,1,1,0,0x1908,0x1401,C.cast(red,P))
u4(uni(p,b'strength'),1,(F*4)(1,0,0,0))
u1f(uni(p,b'hero'),1)
for x,y in poses:
 u2(uni(p,b'tilt'),y/26,-x/23);draw(4,0,3)
 data=(B*(W*H*4))();read(0,0,W,H,0x1908,0x1401,C.cast(data,P))
 gold=np.array(data,dtype=np.int16).reshape(H,W,4)[:,:,:3]
 peak=max(abs(np.diff(gold,axis=i)).max() for i in [0,1])
 assert 0<peak<48,('gold gradient seam',x,y,peak)
print('Gold continuity OK',len(poses),'poses')


sh=[]
for name,typ in [('DOME_VERT',0x8B31),('DOME',0x8B30)]:
 text=re.search(r'export const '+name+r'\s*=\s*`(.*?)`;',code,re.S).group(1).encode()
 s=create(typ);txt=C.c_char_p(text);src(s,1,C.byref(txt),None);compile(s);ok=I();getiv(s,0x8B81,C.byref(ok))
 if not ok.value:
  buf=C.create_string_buffer(12000);log(s,len(buf),None,buf);raise RuntimeError(buf.value.decode())
 sh.append(s)
p=fn(gl,'glCreateProgram',U,[])();attach=fn(gl,'glAttachShader',None,[U,U]);[attach(p,s) for s in sh];fn(gl,'glLinkProgram',None,[U])(p)
getpiv=fn(gl,'glGetProgramiv',None,[U,U,C.POINTER(I)]);ok=I();getpiv(p,0x8B82,C.byref(ok))
if not ok.value:
 buf=C.create_string_buffer(12000);fn(gl,'glGetProgramInfoLog',None,[U,I,P,C.c_char_p])(p,len(buf),None,buf);raise RuntimeError(buf.value.decode())
fn(gl,'glUseProgram',None,[U])(p)
draw_instances=fn(gl,'glDrawArraysInstanced',None,[U,I,I,I])
u4(uni(p,b'rects[0]'),3,(F*12)(.17,.5,.3,.45,.5,.5,.3,.45,.83,.5,-.3,.45))
viewport(0,0,W,H)
for power in [2,2.48,2.85,2.24]:
 frames=[]
 u4(uni(p,b'profile'),1,(F*4)(power,1,.85,.85))
 for v in presets[0]['views']:
  fn(gl,'glClear',None,[U])(0x4000)
  u3(uni(p,b'view'),1,(F*3)(*v))
  draw_instances(5,0,4,3)
  data=(B*(W*H*4))();read(0,0,W,H,0x1908,0x1401,C.cast(data,P))
  assert fn(gl,'glGetError',U,[])()==0
  frames.append(np.array(data).reshape(H,W,4))
  assert frames[-1][:,120:240,3].max()>110
  assert frames[-1][:,240:,3].max()<50
 assert np.mean(np.abs(frames[0].astype(float)-frames[1]))>0.1
print('Dome tests OK')
