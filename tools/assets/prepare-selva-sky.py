"""Standalone authorized artist panorama to native cubemap. No runtime shader.
Usage: python prepare-selva-sky.py <Travessia repo> <output dir>
"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, math, io, sys, subprocess, pathlib, hashlib, json
sha='f23870a9f83d2107ed4bb6ed3014bb8753ae3375'
repo,out=sys.argv[1:];out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True)
raw=subprocess.check_output(['git','-C',repo,'show',sha+':games/divina-comedia/assets/ceus.webp'])
source=Image.open(io.BytesIO(raw)).convert('RGB'); assert source.size==(1536,1024)
# First row only (Selva); last row of this region never samples next chapter.
strip=np.asarray(source.crop((0,0,1536,256)),np.float32);W,H=2048,1024
# Crossfade 80 px at the single authored panorama seam. Opposing edge samples
# blend into one common edge; the rest of the original artwork stays unchanged.
for i in range(80):
    t=(1-i/80)**2*.5;a=strip[:,i].copy();b=strip[:,-1-i].copy();strip[:,i]=a*(1-t)+b*t;strip[:,-1-i]=b*(1-t)+a*t
strip=Image.fromarray(np.uint8(np.clip(strip,0,255))).resize((W,320),Image.Resampling.BICUBIC)
# Sparse stars at high elevations, deterministic (original source sky also had stars).
canvas=np.zeros((H,W,3),np.float32);top=np.array([6,14,32]);horizon=np.array([34,62,73]); bottom=np.array([14,29,39]);
for y in range(H):
    s=np.clip(y/(H*.52),0,1);t=np.clip((y-H*.52)/(H*.48),0,1);canvas[y]=top*(1-s)+horizon*s if y<H*.52 else horizon*(1-t)+bottom*t
stars=Image.fromarray(np.uint8(canvas));draw=ImageDraw.Draw(stars);rng=np.random.default_rng(234890)
for _ in range(630):
    x=int(rng.integers(0,W)); y=int(rng.integers(15,330));v=int(rng.integers(80,185));draw.point((x,y),fill=(v,min(255,v+12),min(255,v+29)))
canvas=np.asarray(stars,np.float32).copy();art=np.asarray(strip,np.float32)
# Art latitudes +60° to +4°; blend high cloud edge, low mountains into scene fog.
start=171
for y in range(320):
    a=float(np.clip(y/55,0,1)*np.clip((319-y)/40,0,1));canvas[start+y]=canvas[start+y]*(1-a)+art[y]*a
# Blend the poles so longitude is undefined but color continuous.
for y in range(10):
    t=y/10;canvas[y]=canvas[y]*t+top*(1-t);canvas[-1-y]=canvas[-1-y]*t+bottom*(1-t)
# PlayCanvas / OpenGL cube face order: +X,-X,+Y,-Y,+Z,-Z.
size=512;st=(np.arange(size,dtype=np.float32)+.5)*2/size-1;s,t=np.meshgrid(st,st);one=np.ones_like(s)
faces=[(one,-t,-s),(-one,-t,s),(s,one,t),(s,-one,-t),(s,-t,one),(-s,-t,-one)];report=[]
for name,face in zip(['px','nx','py','ny','pz','nz'],faces):
    x,y,z=face;d=np.sqrt(x*x+y*y+z*z);h=np.arcsin(y/d);a=np.arctan2(x,z);u=(a/(2*math.pi)+.5)*W-.5;v=np.clip((.5-h/math.pi)*H-.5,0,H-1);i=np.floor(u).astype(int);j=np.floor(v).astype(int);fx=(u-i)[...,None];fy=(v-j)[...,None];i%=W;j2=np.minimum(j+1,H-1);i2=(i+1)%W
    c=(canvas[j,i]*(1-fx)+canvas[j,i2]*fx)*(1-fy)+(canvas[j2,i]*(1-fx)+canvas[j2,i2]*fx)*fy
    path=out/f'night-{name}.png';Image.fromarray(np.uint8(np.clip(c+.5,0,255))).save(path,optimize=True);report.append({'name':path.name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'bytes':path.stat().st_size})
(out/'sky-manifest.json').write_text(json.dumps({'sourceCommit':sha,'sourceSha256':hashlib.sha256(raw).hexdigest(),'size':size,'faces':report},indent=2)+'\n')
