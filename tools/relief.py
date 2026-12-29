"""Convert numeric Web Mercator DEM samples into shaded hypsometry for the atlas."""
from inputs import grid as lst, OUT, CACHE
import os
os.chdir(CACHE)
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter as smooth
import tifffile as tf, shapefile as shp, shapely as sg, imagecodecs
from shapely.geometry import shape
from functools import lru_cache
import sys,time

root=OUT/'terrain'
root.mkdir(exist_ok=True)
continents=[]
for f in shp.Reader('land.zip').iterShapes():
    for g in sg.get_parts(shape(f.__geo_interface__)):
        a,b,c,d=g.bounds
        if g.area>0.00001:continents.append(g)
idx=sg.STRtree(continents)
def grid(xs,ys):
    return (xs-.5)*360, np.rad2deg(np.arctan(np.sinh(np.pi*(1-2*ys))))
def mask(x,y,z):
    xx,yy=grid((x+(np.arange(512)+.5)/512)/2**z,(y+(np.arange(512)+.5)/512)/2**z)
    tile=sg.box(xx[0],yy[-1],xx[-1],yy[0])
    area=np.zeros((512,512),bool)
    for i in idx.query(tile):
        g=continents[i];a,b,c,d=g.bounds
        sx=slice(np.searchsorted(xx,a),np.searchsorted(xx,c))
        sy=slice(np.searchsorted(-yy,-d),np.searchsorted(-yy,-b))
        sg.prepare(g)
        area[sy,sx]|=sg.contains_xy(g,xx[None,sx],yy[sy,None])
    return area
@lru_cache(maxsize=42)
def tile(z,x,y):
    return tf.imread(f'dem/{z}-{x}-{y}.tif').astype('f')
def color(z,x,y):
    h=np.pad(tile(z,x,y),24,mode='edge')
    for a in [-1,0,1]:
        for b in [-1,0,1]:
            if a==b==0 or (z,x+a,y+b) not in gridset:continue
            s,t=(slice(0,24),slice(24,536),slice(-24,None)),(slice(-24,None),slice(None),slice(0,24))
            h[s[b+1],s[a+1]]=tile(z,x+a,y+b)[t[b+1],t[a+1]]
    sea=~mask(x,y,z)
    T=np.s_[24:-24,24:-24]
    # Albers-like green lowlands, warm high terraces and a neutral summit tint.
    land=[(-300,(183,207,175)),(50,(198,215,177)),(200,(206,216,177)),(420,(188,205,163)),(800,(182,196,154)),(1220,(208,203,159)),(1800,(222,199,153)),(2600,(217,187,146)),(3400,(199,172,142)),(4500,(211,189,166)),(5100,(224,208,189)),(6200,(248,242,230)),(9000,(255,255,255))]
    water=[(-10500,(94,145,165)),(-5000,(126,174,193)),(-2600,(140,185,201)),(-700,(159,201,210)),(-150,(170,208,213)),(-45,(178,215,218)),(0,(194,225,223)),(5500,(194,225,223))]
    def ramp(v,steps):
        levels,colors=zip(*steps)
        return np.stack([np.interp(v,levels,c) for c in zip(*colors)],-1).astype('f')
    elev=smooth(h,0.85)[T]
    c=np.where(sea[:,:,None],ramp(smooth(h,2.4)[T],water),ramp(elev,land))
    # Uniform north-west illumination. Multi-scale gradients suppress flat plains noise.
    k=(2**(z-5))*np.cosh(np.pi*(1-2*(y+np.arange(-24,536)/512)/2**z))[:,None]
    def light(src,s):
        dy,dx=np.gradient(src)
        dx*=k*s; dy*=k*s
        return ((0.67*dx+0.74*dy+1.12)/np.sqrt(1+dx*dx+dy*dy)-1.12)[T]
    h=np.maximum(h,0)
    sh=light(h,.0048)*47+light(smooth(h,1.7),.004)*31+light(smooth(h,5),.0035)*17
    sh+=np.clip((h[T]-smooth(h,2.2)[T])*0.057,-13,12)
    sh=61*np.tanh(sh/65)
    sh[sea]=0
    c+=sh[:,:,None]*np.array([1,.94,.82],dtype='f')
    # Subtle cool contact rim at shorelines.
    if sea.any() and not sea.all():
        rim=smooth(sea.astype('f'),2.5)
        c-=np.where(sea,1-rim,rim)[:,:,None]*np.array([42,24,14])
    c=np.clip(c,0,255).astype('uint8')
    result=imagecodecs.webp_encode(np.ascontiguousarray(c),level=87,lossless=False)
    (root/f'{z}-{x}-{y}.webp').write_bytes(result)
gridset=set(lst)
if __name__=='__main__':
    for j,(z,x,y) in enumerate(lst):
        if len(sys.argv)>1 and int(sys.argv[1])!=z:continue
        needed=[f'dem/{l}-{i}-{k}.tif' for l,i,k in lst if z==l and abs(x-i)<2 and abs(y-k)<2]
        if not all(Path(s).is_file() for s in needed):continue
        color(z,x,y)
        if j%16==0:print(j,z,x,y,flush=True)
