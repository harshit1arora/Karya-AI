"""Offline orthographic 3D portraits. Runtime uses the pre-rendered WebP views."""
from pathlib import Path
from math import sin,cos,pi
import numpy as np
from PIL import Image,ImageColor
out=Path(__file__).resolve().parents[1]/"public/workers"
out.mkdir(parents=True,exist_ok=True)
palette={
 "clinic":("#edf6ff","#26acc2","#b96c48"),
 "fittings":("#247ad5","#224577","#d68a55"),
 "electrical":("#29446a","#ffb923","#935237"),
 "pump":("#267d65","#f68a28","#c27951"),
 "site":("#e8722f","#ffdf68","#a65638"),
 "field":("#425f9c","#203c60","#bb744a"),
 "general":("#8066c8","#6953a6","#d69061")}
ink="#291e27";silver="#becdda";white="#fffdfa";dark="#223347"
def draw(role,angle,mouth=0):
 shirt,hat,skin=palette[role]
 size=600
 zbuf=np.full((size,size),-1000.,dtype=np.float32)
 color=np.zeros((size,size,4),dtype=np.uint8)
 c,s=cos(angle),sin(angle)
 # Solve the front intersection of each view ray with a rotated ellipsoid.
 def oval(x,y,z,a,b,d,paint,shine=.13):
  u,v=100+(x-100)*c+z*s, z*c-(x-100)*s
  w=(a*a*c*c+d*d*s*s)**.5
  left,right=max(0,int((u-w)*3)),min(size,int((u+w)*3+1))
  top,bottom=max(0,int((y-b)*3)),min(size,int((y+b)*3+1))
  if left>=right or top>=bottom:return
  yy,xx=np.ogrid[top:bottom,left:right]
  dx,dy=xx/3-u,yy/3-y
  A=s*s/a**2+c*c/d**2
  B=dx*s*c*(1/d**2-1/a**2)
  det=B*B-A*(dx**2*(c*c/a**2+s*s/d**2)+dy**2/b**2-1)
  dz=(-B+np.sqrt(np.maximum(0,det)))/A
  depth=zbuf[top:bottom,left:right]
  visible=(det>0)&(v+dz>depth)
  depth[visible]=(v+dz)[visible]
  nx=dx*(c*c/a**2+s*s/d**2)+dz*s*c*(1/d**2-1/a**2)
  ny=dy/b**2
  nz=B+A*dz
  length=np.sqrt(nx*nx+ny*ny+nz*nz)+1e-10
  diffuse=np.clip((-.5*nx-.62*ny+.60*nz)/length,0,1)
  gloss=np.clip((-.26*nx-.35*ny+.90*nz)/length,0,1)**18
  rim=(1-np.clip(nz/length,0,1))**3
  base=np.array(ImageColor.getrgb(paint))
  rgb=base*(.64+.40*diffuse[visible,None])+255*(shine*gloss[visible,None]+.13*rim[visible,None])
  pixels=color[top:bottom,left:right]
  pixels[visible,:3]=np.clip(rgb,0,255).astype(np.uint8)
  pixels[visible,3]=255
 def ball(x,y,z,r,col):oval(x,y,z,r,r,r,col)
 def tube(points,r,col):
  for a,b in zip(points,points[1:]):
   for t in np.linspace(0,1,1+int(np.linalg.norm(np.subtract(a,b))/.9)):
    ball(*(np.array(a)*(1-t)+np.array(b)*t),r,col)
 # Jacket, neck and head
 oval(100,191,-4,70,59,35,shirt)
 oval(100,138,13,24,13,18,hat)
 oval(100,126,8,18,20,19,skin)
 oval(100,82,0,46,48,39,ink)
 for x in (58,142):
  oval(x,90,0,10,13,8,skin)
  oval(x,90,6,5,8,3,"#964d3c")
 oval(100,88,4,43,43,39,skin)
 oval(100,103,12,38,31,31,skin)
 for x in (83,117):
  oval(x,90,40,4.5,6.2,3.2,ink,.25)
  ball(x-1.2,88,43,1.35,white)
  oval(x,78,39,7,2.4,3,ink)
 oval(100,101,43,5.3,4.3,4.6,skin)
 if mouth:
  oval(100,113,41,8,mouth,2,"#51212c")
  oval(100,113-mouth*.58,43,6,mouth*.21,1,white)
  oval(100,113+mouth*.54,43,4,mouth*.22,1,"#d57371")
 else: tube([(91,112,41),(95,115,41),(100,116,41),(105,115,41),(109,112,41)],1.55,"#642e29")
 for x in [62,138]:oval(x,69,14,6,14,8,ink)
 if role in ("field","general"):
  oval(99,51,3,46,23,40,ink)
  for x in range(65,138,14):ball(x,53+(x%6),24,13,ink)
  if role=="field":
   oval(53,90,3,10,15,11,dark);tube([(51,95,9),(57,111,32),(76,115,40)],2,dark);ball(77,115,40,4,dark)
 else:
  oval(100,57,0,50,36,45,hat)
  oval(100,61,3,53,8,49,hat)
  if role=="clinic":
   oval(100,49,44,12,12,3,white)
   oval(100,49,48,7,2,2,"#168ca2");oval(100,49,48,2,7,2,"#168ca2")
  else:
   oval(100,62,28,51,5,30,hat)
   if role!="fittings":oval(100,40,29,7,21,13,hat)
 if role=="clinic":
  for x in (79,121):tube([(x,131,18),(x,146,30),(x,166,35)],2.3,dark)
  tube([(79,166,35),(84,179,36),(96,181,37),(103,164,36)],2,dark)
  ball(121,167,37,9,dark);ball(121,167,42,7,silver)
  for y in (148,163,178):ball(99,y,32,2.4,hat)
 elif role in ("fittings","pump","electrical"):
  for x in (73,127):
   oval(x,170,27,7,34,5,dark);ball(x,157,32,3,silver)
  if role=="electrical":
   oval(148,126,44,3,29,3,silver,.45)
   oval(148,102,44,4,7,3,silver)
   oval(148,161,44,10,22,10,"#ff781d")
   oval(148,146,44,11,4,11,hat)
  else:
   oval(148,151,44,6,34,6,silver,.4)
   oval(148,125,44,14,10,7,silver,.4)
   for sign in (-1,1):
    tube([(148+sign*9,123,44),(148+sign*12,114,44),(148+sign*10,108,44)],4,silver)
   oval(148,151,49,2,13,1,"#738da4")
  oval(147,170,48,15,13,12,skin)
  for y in (163,169,175):oval(151,y,59,9,3.3,4,skin)
  oval(138,163,57,6,8,6,skin)
 else:
  if role=="site":
   for x in (74,126):oval(x,165,27,8,32,4,"#ffe56a")
  tube([(125,150,39),(155,150,39)],13,dark)
  tube([(125,161,39),(155,161,39)],13,dark)
  tube([(125,172,39),(155,172,39)],13,dark)
  for y in range(146,178):tube([(122,y,52),(157,y,52)],3,white)
  oval(139,141,56,10,4,3,silver)
  for y in (151,158,165):oval(138,y,56,11,1,1,shirt)
  ball(159,170,55,10,skin)
 # Screen-space contact shadow at depth discontinuities.
 occ=np.zeros_like(zbuf)
 for dx,dy in [(1,2),(4,5),(-4,4),(6,-1),(-3,-3),(2,8)]:
  occ+=np.clip((np.roll(zbuf,(dy,dx),axis=(0,1))-zbuf-1)/10,0,1)
 color[:,:,:3]=(color[:,:,:3]*(1-occ[:,:,None]*.046)).astype(np.uint8)
 return Image.fromarray(color).resize((340,340),Image.Resampling.LANCZOS) if not mouth else Image.fromarray(color)
if __name__=="__main__":
 for role in palette:
  for i,a in enumerate([0,-.26,.26]):
   draw(role,a).save(out/f"{role}-{i}.webp",quality=90)
