"""Extract streets and TransMilenio carriageways in the same coordinates as city.py."""
from pathlib import Path
import json
import math
import struct
import sys
from collections import Counter
import osmium
from shapely.geometry import LineString

path = Path(sys.argv[1]) / 'bogota.osm.pbf'
roads, names = [], {'': 0, 'TransMilenio': 1}
nodes = Counter()
widths = dict(trunk=13, primary=12, secondary=10, tertiary=8, unclassified=7, residential=7,
              trunk_link=7, primary_link=7, secondary_link=7, tertiary_link=6)
for way in osmium.FileProcessor(path).with_locations():
    if not way.is_way():
        continue
    t = way.tags
    highway = t.get('highway')
    bus = highway == 'busway' or (highway == 'service' and t.get('bus') in ('yes', 'designated'))
    if (highway not in widths and not bus) or t.get('area') == 'yes':
        continue
    pts = [(round((n.lon+74.1)*222000), round((4.63-n.lat)*221200)) for n in way.nodes if n.location.valid()]
    if len(pts) < 2 or any(max(abs(x),abs(z))>=32768 for x,z in pts):
        continue
    if t.get('oneway') == '-1':
        pts.reverse()
    one = t.get('oneway') in ('yes','1','-1') or t.get('junction') == 'roundabout'
    width = 7 if bus else widths[highway]
    if one and t.get('lanes','').isdigit():
        width = max(5,min(width,3*int(t.get('lanes'))+1))
    name = 'TransMilenio' if bus else t.get('name','')
    index = names.setdefault(name, len(names))
    nodes.update(pts)
    bridge = t.get('bridge') not in (None, 'no')
    roads.append((pts,width,int(one) + int(bus)*2 + int(bridge)*4,index))

# Keep junction nodes even on an otherwise straight road, so traffic can change streets.
data = bytearray()
for pts, width, flags, index in roads:
    start = 0
    for i in range(1,len(pts)):
        if nodes[pts[i]] < 2 and i != len(pts)-1:
            continue
        path = LineString(pts[start:i+1]).simplify(1.65,preserve_topology=False)
        start = i
        for (x,z),(u,v) in zip(path.coords, list(path.coords)[1:]):
            if x==u and z==v: continue
            count = math.ceil(math.hypot(u-x,v-z)/320)
            for j in range(count):
                point = lambda k: (round(x+(u-x)*k/count),round(z+(v-z)*k/count))
                a,b = point(j), point(j+1)
                if max(map(abs,(*a,*b))) > 24576: continue
                data.extend(struct.pack('<hhhhHBB', *a, *b, index, width, flags))

labels = json.dumps(list(names),ensure_ascii=False,separators=(',',':')).encode()
if len(labels)%2: labels+=b' '
Path('public/world/streets.bin').write_bytes(struct.pack('<I',len(labels))+labels+data)
print(len(data)//12, 'edges', len(names), 'names')
