"""Pack Bogotá cadastral construction parts for the skyline and local street meshes."""

from concurrent.futures import ThreadPoolExecutor
import gzip
import json
from pathlib import Path
import struct
import subprocess
import sys

import numpy as np
import pyogrio
import shapely as sh

base = Path("public/world")
source = Path(sys.argv[1]) / "CONST.shp"
size = 768
# Get the play area's exclusion zones from the same definitions used at runtime.
zones = json.loads(
    subprocess.check_output(
        [
            "node",
            "--input-type=module",
            "-e",
            """
import {sites} from './src/geography.ts'
import {runways,finalDistance} from './src/runway.ts'
console.log(JSON.stringify({
  sites, strips:runways.map(r=>[r.point(-finalDistance),r.point(r.length+finalDistance)])
}))
""",
        ]
    )
)


def barriers():
    streets = (base / "streets.bin").read_bytes()
    offset = 4 + struct.unpack_from("<I", streets)[0]
    segments = np.frombuffer(streets, dtype="<i2", offset=offset).reshape(-1, 6)
    roads = sh.linestrings(segments[:, :4].reshape(-1, 2, 2) * 0.5)
    buffers = sh.buffer(roads, (segments[:, 5] & 255) * 0.5 + 1.58, quad_segs=3)
    reserved = []
    for s in zones["sites"]:
        c, a = np.cos(s["rotation"]), np.sin(s["rotation"])
        for x, z, width, depth in s.get("plots", [[0, 0, *s["footprint"]]]):
            w, d = width / 2 + 1.5, depth / 2 + 1.5
            corners = np.array([[-w, -d], [-w, d], [w, d], [w, -d]]) + [x, z]
            reserved.append(sh.Polygon(corners @ [[c, -a], [a, c]] + [s["x"], s["z"]]))
    for points in zones["strips"]:
        reserved.append(sh.LineString([(p["x"], p["z"]) for p in points]).buffer(65))
    return sh.STRtree(np.concatenate((buffers, reserved)))


def records():
    for start in range(0, pyogrio.read_info(source)["features"], 100000):
        _, _, wkb, (levels, lots) = pyogrio.raw.read(
            source,
            columns=["CONNPISOS", "LOTECODIGO"],
            skip_features=start,
            max_features=100000,
        )
        parts = sh.from_wkb(wkb)
        parts = sh.transform(parts, lambda p: (p - [-74.1, 4.63]) * [111000, -110600])
        center = sh.get_coordinates(sh.centroid(parts))
        area = sh.area(parts)
        keep = (
            (np.abs(center).max(axis=1) < 12240)
            & (area >= np.where(levels >= 5, 9, 24))
            & (area < 80000)
            & (levels > 0)
        )
        # Keep parcel colours consistent across stepped roof sections. Do not ship IDs.
        seeds = np.fromiter((hash_lot(l) for l in lots[keep]), dtype="uint8")
        cells = (center[keep] // size).astype("i")
        yield parts[keep], levels[keep], seeds, cells[:, 0] * 100 + cells[:, 1]


def hash_lot(value):
    h = 17
    for b in str(value).encode():
        h = (h * 31 + b) & 255
    return h


def encode(parts, levels, seeds):
    data = bytearray()
    for poly, n, seed in zip(parts, levels, seeds):
        rings = [poly.exterior, *poly.interiors]
        data.extend(struct.pack("<BB", n, seed))
        for i, ring in enumerate(rings):
            points = np.asarray(ring.coords)[:-1]
            data.extend(
                struct.pack("<H", len(points) | (0x8000 if i < len(rings) - 1 else 0))
            )
            data.extend((points * 2).astype("<i2").tobytes())
    return data


def process(item):
    key, indices = item
    i, j = round(key / 100), int(key - round(key / 100) * 100)
    p = parts[indices]
    box = sh.box(*sh.total_bounds(p))
    cuts = mask.geometries[mask.query(box)]
    # Work in metres, trimming only where the playable street/landmark is wider
    # than its cadastral counterpart. Keep courtyards and different roof levels.
    if len(cuts):
        clip = sh.union_all(cuts)
        sh.prepare(clip)
        touch = sh.intersects(clip, p)
        p[touch] = sh.difference(sh.make_valid(p[touch]), clip)
    p, idx = sh.get_parts(p, return_index=True)
    idx = indices[idx]
    valid = (sh.get_type_id(p) == 3) & (sh.area(p) > 7)
    p, idx = p[valid], idx[valid]
    p = sh.simplify(p, np.where(levels[idx] >= 5, 0.42, 0.66))
    p = sh.set_precision(sh.make_valid(p), 0.5)
    p, k = sh.get_parts(p, return_index=True)
    idx = idx[k]
    valid = (sh.get_type_id(p) == 3) & (sh.area(p) >= np.where(levels[idx] >= 5, 8, 18))
    p, idx = p[valid], idx[valid]
    p = sh.orient_polygons(p)
    tall = levels[idx] >= 5
    return (
        i,
        j,
        encode(p[tall], levels[idx[tall]], seeds[idx[tall]]),
        encode(p[~tall], levels[idx[~tall]], seeds[idx[~tall]]),
        int(tall.sum()),
        int((~tall).sum()),
    )


def tile(i, j, data):
    return struct.pack("<hhI", i, j, len(data)) + data


def write_blocks(groups):
    folder = base / "blocks"
    folder.mkdir(exist_ok=True)
    for (i, j), data in groups.items():
        (folder / f"{i}_{j}.bin").write_bytes(
            gzip.compress(data, compresslevel=6, mtime=0)
        )


if __name__ == "__main__":
    mask = barriers()
    parts, levels, seeds, keys = map(np.concatenate, zip(*records()))
    order = np.argsort(keys)
    cells, starts = np.unique(keys[order], return_index=True)
    print("Read", len(parts), "parts in", len(cells), "tiles", flush=True)
    groups = {}
    skyline = bytearray()
    total = high = count = 0
    with ThreadPoolExecutor(max_workers=7) as pool:
        for k, (i, j, big, small, nt, nl) in enumerate(
            pool.map(process, zip(cells, np.split(order, starts[1:])))
        ):
            if not big and not small:
                continue
            skyline.extend(tile(i, j, big))
            groups.setdefault((i // 3, j // 3), bytearray()).extend(tile(i, j, small))
            total += len(small)
            high += nt
            count += nl
            if k % 60 == 0:
                print(k, high, count, total, flush=True)
    (base / "skyline.bin").write_bytes(skyline)
    write_blocks(groups)
    print(
        high, "skyline parts,", count, "local parts,", len(skyline), "+", total, "bytes"
    )
