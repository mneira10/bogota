"""Resample Mapzen elevation tiles to our local, north-up 64 m grid."""
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
import requests
from scipy.ndimage import map_coordinates, gaussian_filter

cache = Path(sys.argv[1])
offset = np.arange(-320,321)*64
n = 4096
x = ((-74.1 + offset/111000)/360 + .5)*n
y = (1 - np.arcsinh(np.tan(np.deg2rad(4.63 - offset/110600)))/np.pi) * n / 2
left, top = int(x.min()), int(y.min())
def tile(pair):
    i, j = pair
    dest = cache/f'{i}_{j}.png'
    if not dest.exists():
        r = requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{i}/{j}.png', timeout=30)
        r.raise_for_status()
        dest.write_bytes(r.content)
    rgb = np.asarray(Image.open(dest), dtype=np.float32)
    return rgb[:,:,0] * 256 + rgb[:,:,1] + rgb[:,:,2] / 256 - 32768

cols, rows = range(left, int(x.max())+1), range(top, int(y.max())+1)
with ThreadPoolExecutor(5) as pool:
    tiles = list(pool.map(tile, ((i, j) for j in rows for i in cols)))
raw = np.block([tiles[i:i+len(cols)] for i in range(0, len(tiles), len(cols))])
ground = map_coordinates(raw, np.meshgrid((y-top)*256-.5, (x-left)*256-.5,indexing='ij'), order=1)
# Smooth radar noise on the plain, keep definition on the ridges.
mix = np.clip((ground-2600)/120,0,1)
ground = (1-mix)*gaussian_filter(ground,1.7) + mix*gaussian_filter(ground,.55)
print(ground.min(),ground.max(),ground.shape)
ground.round().astype('<u2').tofile('public/world/elevation.bin')
