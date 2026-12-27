"""Bake ground and navigation layers, and streamable bounds for the 3D city."""
import sys
from pathlib import Path
import random
from itertools import pairwise
from math import sin, cos, hypot
import osmium
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops

cache = Path(sys.argv[1])
out = Path('public/world')
random.seed(46)
rng = np.random.default_rng(46)
# Reference origin is in the center of the playable rectangle.
extent, resolution = 12288, 4
size = extent * 2 // resolution
def pt(x,z):
    return (x+extent) / resolution, (z+extent) / resolution

roads, parks, water, urban, rivers, runways = [], [], [], [], [], []
widths = dict(motorway=22, trunk=20, primary=17, secondary=14, tertiary=11,
              unclassified=8, residential=8, motorway_link=10, trunk_link=10, primary_link=9)
for w in osmium.FileProcessor(cache/'bogota.osm.pbf').with_locations():
    if not w.is_way(): continue
    t = w.tags
    h = t.get('highway')
    width = widths.get(h, 0)
    if width:
        layer = roads
    elif t.get('aeroway') in ['runway', 'taxiway']:
        layer = runways
    elif t.get('leisure') in ['park','garden','pitch','golf_course','recreation_ground','common','nature_reserve'] or t.get('landuse') in ['grass','meadow','cemetery','recreation_ground','forest']:
        layer = parks
    elif t.get('natural') == 'water' or t.get('waterway') == 'riverbank':
        layer = water
    elif t.get('waterway') in ['river','canal','stream']:
        layer = rivers
    elif t.get('landuse') in ['residential','commercial','industrial','retail','construction']:
        layer = urban
    else: continue
    p = [pt((n.lon+74.1)*111000, (4.63-n.lat)*110600) for n in w.nodes if n.location.valid()]
    if len(p)<2: continue
    if layer is roads:
        layer.append((width,p))
    elif layer is runways:
        layer.append((t['aeroway']=='runway',p))
    elif layer is rivers:
        layer.append(p)
    elif len(p)>2 and w.is_closed(): layer.append(p)
print('roads',len(roads),'parks',len(parks))
roads.sort(key=lambda r:r[0])
b = np.load(cache/'footprints.npy')
x,z,w,d,a,floors = b.T
# Choose the largest/tallest representative of each cell. Retain high-rises at higher resolution.
def select(key,score):
    order = np.argsort(-score)
    _, unique = np.unique(key[order],return_index=True)
    return order[unique]
cell = np.where(floors>6, 17, 32)
key = (x//cell)*10000 + z//cell + (cell==17)*1e8
indices = select(key,np.sqrt(w*d)*np.maximum(floors,1)**.65)
models = b[indices].copy()
# A larger minimum roof size stands in for a cluster of narrow adjacent lots.
models[:,2:4] = np.maximum(models[:,2:4]*.9, np.where(models[:,5:6] > 6, 11, 18))
models[:,5] = np.maximum(1,models[:,5])
# Compact records ordered spatially. The runtime groups them in view-dependent batches.
models = models[np.argsort((models[:,0]//512)*1000 + models[:,1]//512)]
packed = np.empty((len(models),8),dtype=np.uint8)
packed[:,:4].view('<i2')[:] = np.rint(models[:,:2])
packed[:,4:] = np.rint(models[:,2:] * [1,1,255/np.pi,1]).clip(0,255)
packed.tofile(out/'buildings.bin')
print('models',len(packed))

# The map follows the same projection as the flight, but with stronger road hierarchy.
navigation = Image.new('RGB',(size,size),'#345a50')
nav = ImageDraw.Draw(navigation)
ground = Image.new('RGB',(size,size),'#89a763')
land = ImageDraw.Draw(ground)
for p in urban:
    land.polygon(p, '#c4ac90')
    nav.polygon(p, '#354e53')
for p in parks:
    land.polygon(p,random.choice(['#75a654','#79a556','#88b15e','#79a163']))
    nav.polygon(p, '#4e8064')
for p in water:
    land.polygon(p, '#429ca0')
    land.line(p, '#73c2b1',2)
    nav.polygon(p, '#32859a')
for p in rivers:
    land.line(p,'#508e83',3)
    nav.line(p,'#32859a',5)
for wide,p in runways:
    land.line(p,'#67696a',17 if wide else 7)
    if wide: land.line(p,'#e8ded3',1)
    nav.line(p,'#96a5a4',17 if wide else 7)
for width,p in roads:
    k = max(2,round(width/resolution))
    if width >= 14: land.line(p, '#d8c4a7',k+2,joint='curve')
    land.line(p, '#747574' if width >= 11 else '#99948b',k,joint='curve')
    if width >= 17: land.line(p,'#dcb875',1)
    nav.line(p, '#becbc1' if width>=16 else '#819595' if width>=11 else '#61787b',
             6 if width>=16 else 4 if width>=11 else 2, joint='curve')
navigation.resize((2048,2048), Image.Resampling.LANCZOS).save(out/'map.webp',quality=83)

# Bake roof color and shadows so distant districts still have detail beyond geometry LODs.
shade = Image.new('L',(size,size),255)
shadow = ImageDraw.Draw(shade)
roofs = Image.new('RGBA',(size,size))
paint = ImageDraw.Draw(roofs)
palette = ['#cca17a','#c08866','#b77352','#be6f4a','#ce8963','#e4be90','#ece0c4','#ce9a82','#bcb4a4','#ce8261']
for x,z,w,d,a,f in models:
    u,v = pt(x,z)
    ca,sa = cos(a)*w/8, sin(a)*w/8
    cb,sb = -sin(a)*d/8, cos(a)*d/8
    rect = [(u+sx*ca+sy*cb,v+sx*sa+sy*sb) for sx,sy in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    depth = min(54, f*1.2+1)
    cast = [(i+depth*.75,j+depth*.64) for i,j in rect]
    shadow.polygon(cast,156)
    for i in range(4):
        shadow.polygon([rect[i-1],rect[i],cast[i],cast[i-1]],156)
    paint.polygon(rect,random.choice(palette))
    paint.line(rect[:2], '#ab7256',1)
ground = ImageChops.multiply(ground,shade.filter(ImageFilter.GaussianBlur(.6)).convert('RGB'))
ground.paste(roofs,mask=roofs)
# Tree positions along avenues and in parks. Cap each cell to limit overdraw.
trees = set()
def plant(i,j):
    if 0<i<size and 0<j<size:
        trees.add((int(i//5),int(j//5)))
for width,p in roads:
    if width<11: continue
    for (i,j),(u,v) in pairwise(p):
        l = hypot(u-i,v-j)
        if l<1: continue
        dx,dy = (u-i)/l,(v-j)/l
        for k in range(0,int(l),7):
            side = (width/8+1.7)*random.choice([-1,1])
            plant(i+dx*k-dy*side,j+dy*k+dx*side)
samples = rng.integers(size,size=(400000,2))
green = np.array(ground)[samples[:,1],samples[:,0]].astype(int)
for i,j in samples[(green[:,1]-green[:,0] > 32) & (green[:,1]>green[:,2])]:
    plant(i,j)
coords = np.array(sorted(trees))*20-extent+rng.integers(1,19,size=(len(trees),2))
coords.astype('<i2').tofile(out/'trees.bin')
print('trees',len(coords))
land = ImageDraw.Draw(ground)
for x,z in coords:
    u,v=pt(x,z)
    land.ellipse((u,v,u+3,v+3),'#536841')
    land.ellipse((u-2,v-2,u+1,v+1),random.choice(['#517739','#759439','#417142']))
# Paint clusters of forest crowns and the small clearings on the eastern hills.
heights = np.fromfile(out/'elevation.bin','<u2').reshape(641,641)[128:513,128:513]
hills = np.argwhere(heights > 2640)
for r,c in hills:
    x,z = int(c)*16,int(r)*16
    n = 9 + int(6*sin(x*.013 + cos(z*.035)) + 4*sin(z*.027+x*.018))
    for i in range(n):
        u,v = x+random.randint(-9,9),z+random.randint(-9,9)
        if not (0<u<size and 0<v<size): continue
        red,g,blue = ground.getpixel((u,v))
        if g - red < 14 or blue > g: continue
        radius = random.choice([2,3,4,5,7,8])
        tint = random.choice(['#6a8646','#7b9f55','#648547','#689650','#618f52','#789750','#89a95c'])
        land.ellipse((u-radius,v-radius,u+radius,v+radius),tint)
ground.resize((4096,4096),Image.Resampling.LANCZOS).save(out/'ground.webp',quality=79,method=4)
