"""Convert the city's cadastral polygons into compact, oriented building bounds."""
from pathlib import Path
import sys
import numpy as np
import pyogrio
import shapely

cache = Path(sys.argv[1])
pieces = []
for start in range(0, pyogrio.read_info(cache/'CONST.shp')['features'], 100000):
    _, _, wkb, [floors] = pyogrio.raw.read(cache/'CONST.shp', columns=['CONNPISOS'],
                                         skip_features=start, max_features=100000)
    shapes = shapely.from_wkb(wkb)
    center = np.array(shapely.get_coordinates(shapely.centroid(shapes)))
    center = (center - [-74.1, 4.63]) * [111000, -110600]
    keep = (np.abs(center).max(axis=1) < 12240) & (shapely.area(shapes) > 35 / 111000**2)
    # Fit a rectangle to each footprint along the longest edge.
    points, ix = shapely.get_coordinates(shapes[keep], return_index=True)
    points = (points - [-74.1, 4.63]) * [111000, -110600]
    starts = np.flatnonzero(np.r_[True, np.diff(ix) != 0])
    edges = np.diff(points, axis=0, prepend=[[0., 0.]])
    edges[starts] = 0
    lengths = (edges**2).sum(axis=1)
    longest = np.maximum.reduceat(lengths, starts)
    ids = np.minimum.reduceat(np.where(lengths == longest[ix], np.arange(len(ix)), len(ix)), starts)
    a = np.arctan2(edges[ids, 1], edges[ids, 0]) % np.pi
    c, s = np.cos(a)[ix], np.sin(a)[ix]
    u = c*points[:, 0] + s*points[:, 1]
    v = c*points[:, 1] - s*points[:, 0]
    w = np.maximum.reduceat(u, starts) - np.minimum.reduceat(u, starts)
    d = np.maximum.reduceat(v, starts) - np.minimum.reduceat(v, starts)
    pieces.append(np.column_stack([center[keep], w, d, a, floors[keep]]))
b = np.concatenate(pieces)
b = b[(b[:, 2:4].min(axis=1) > 3) & (b[:, 2:4].max(axis=1) < 250)]
print(len(b), 'footprints', b[b[:,5].argsort()[-15:]])
np.save(cache/'footprints.npy', b)
