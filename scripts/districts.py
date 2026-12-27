"""Match clipped meshes to UAECD lots and retrieve registered 2025 aerial tiles."""

from collections import Counter, defaultdict
from pathlib import Path
import gzip
import json
import struct
import sys
import numpy as np
import pyogrio
import requests
import shapely as sh

source = Path(sys.argv[1])
world = Path("public/world")
out = world / "north"
out.mkdir(exist_ok=True)
centres = {"usaquen": (7664, -7207), "parque93": (5740, -5173)}
half = 320
service = (
    "https://serviciosgis.catastrobogota.gov.co/image/services/imagenesfunciones/"
    "orthourbana2025funcion/ImageServer/WMSServer"
)


def use(code):
    if code in (1, 2, 37, 38):
        return 3  # housing
    if code in (3, 4, 6, 7, 39, 40, 41, 42, 57):
        return 4  # retail
    if code in (56, 60):
        return 5  # restaurants
    if code in (15, 20, 45):
        return 6  # offices and clinics
    if code in (21, 46):
        return 7  # hotels
    return 8


def tiles(data):
    cursor = 0
    while cursor < len(data):
        i, j, size = struct.unpack_from("<hhI", data, cursor)
        cursor += 8
        yield i * 100 + j, np.frombuffer(data[cursor : cursor + size], "<i2")
        cursor += size


def parts(words):
    start = 0
    while start < len(words):
        i = start + 1
        rings = []
        while True:
            n = int(words[i])
            end = i + 1 + 2 * (n & 32767)
            rings.append(words[i + 1 : end].reshape(-1, 2) * 0.5)
            i = end
            if n >= 0:
                break
        yield start, rings
        start = i


# Join against the source lot *before* simplifying. Only category and edge
# flags go to the client. Do not publish municipal identifiers.
_, _, _, (lots, kinds, areas) = pyogrio.raw.read(source / "TUSO.dbf")
uses = defaultdict(Counter)
for lot, code, area in zip(lots, kinds, areas):
    uses[lot][use(int(code))] += float(area)
high = dict(tiles((world / "skyline.bin").read_bytes()))
network = (world / "streets.bin").read_bytes()
raw = np.frombuffer(
    network, "<i2", offset=4 + struct.unpack_from("<I", network)[0]
).reshape(-1, 6)
roads = sh.STRtree(sh.linestrings(raw[:, :4].reshape(-1, 2, 2) * 0.5))
result = {}
for name, (x, z) in centres.items():
    west, east = [(x + u) / 111000 - 74.1 for u in (-half, half)]
    south, north = [4.63 - (z + v) / 110600 for v in (half, -half)]
    tile = out / (name + ".jpg")
    if not tile.exists():
        response = requests.get(
            service,
            params=dict(
                SERVICE="WMS",
                VERSION="1.3.0",
                REQUEST="GetMap",
                LAYERS="orthourbana2025funcion",
                STYLES="",
                CRS="EPSG:4326",
                BBOX=f"{south},{west},{north},{east}",
                WIDTH=2048,
                HEIGHT=2048,
                FORMAT="image/jpeg",
            ),
            timeout=50,
        )
        response.raise_for_status()
        if not response.content.startswith(b"\xff\xd8"):
            raise ValueError(response.text[:240])
        tile.write_bytes(response.content)
    _, _, geom, (levels, keys) = pyogrio.raw.read(
        source / "CONST.shp",
        columns=["CONNPISOS", "LOTECODIGO"],
        bbox=(west, south, east, north),
    )
    polygons = sh.transform(
        sh.from_wkb(geom), lambda p: (p - [-74.1, 4.63]) * [111000, -110600]
    )
    index = sh.STRtree(polygons)
    found = set()
    for i in range((x - half) // 768, (x + half) // 768 + 1):
        for j in range((z - half) // 768, (z + half) // 768 + 1):
            ident = i * 100 + j
            path = world / "blocks" / f"{i // 3}_{j // 3}.bin"
            local = dict(tiles(gzip.decompress(path.read_bytes())))
            for tag, data in [(ident, local[ident]), (ident + 10000, high[ident])]:
                for start, rings in parts(data):
                    ring = rings[0]
                    center = (ring.min(axis=0) + ring.max(axis=0)) / 2
                    if np.max(abs(center - [x, z])) > half:
                        continue
                    shape = sh.Polygon(ring, rings[1:])
                    point = shape.representative_point()
                    lot = keys[index.nearest(point)]
                    if not uses[lot]:
                        continue
                    found.add(lot)
                    category = uses[lot].most_common(1)[0][0]
                    # Storefronts only on exposed walls facing the street. The
                    # outward normal is on the right of each oriented edge.
                    diff = ring - np.roll(ring, 1, axis=0)
                    direction = diff / np.linalg.norm(diff, axis=1)[:, None]
                    normal = direction[:, [1, 0]] * [1, -1]
                    mid = ring - diff / 2
                    outside = sh.points(mid + normal * 1.25)
                    neighbours, adjacent = index.query(outside, predicate="within")
                    face = sh.points(mid)
                    lines = roads.geometries.take(roads.nearest(face))
                    facing = (sh.distance(lines, face) < 24) & (
                        sh.distance(lines, outside) + 0.7 < sh.distance(lines, face)
                    )
                    flags = facing.astype(int)
                    # A lower adjacent wing should not blank the windows
                    # above it. Road clearance may cut into the source lot.
                    covered = (levels[adjacent] >= (data[start] & 255)) & (
                        keys[adjacent] != lot
                    )
                    flags[neighbours[covered]] = 2
                    # Use the parcel's main use upstairs, but pick up a smaller
                    # restaurant or retail tenant at street level on mixed lots.
                    front = next((k for k in (5, 4) if uses[lot][k] >= 25), category)
                    result.setdefault(tag, {})[start] = [
                        category,
                        front,
                        "".join(map(str, flags)),
                    ]
    print(name, len(found), "matched lots")
Path("src/lotUse.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
