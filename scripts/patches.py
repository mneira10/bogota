"""Capture one 512 m cell from Bogotá's open data, then build game assets offline."""

import argparse
import gzip
import hashlib
import json
import re
import struct
from io import BytesIO
from pathlib import Path

import numpy as np
import requests
import shapely as sh
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[1]
WORLD = ROOT / "public/world"
SOURCES = ROOT / "scripts/patches"
INDEX = ROOT / "src/patches.json"
GIS = "https://serviciosgis.catastrobogota.gov.co"
AERIAL = (
    GIS
    + "/image/services/imagenesfunciones/orthourbana2025funcion/ImageServer/WMSServer"
)
MAP = GIS + "/arcgis/rest/services/Mapa_Referencia/Mapa_Referencia/MapServer"
LAYERS = {"road": 15, "walk": 16, "median": 17}
SIZE = 512
PIXELS = 2048
HALF = SIZE // 2
CELL = sh.box(-HALF, -HALF, HALF, HALF)


def canonical(obj):
    return (
        json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False) + "\n"
    ).encode()


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def polygons(geom):
    if geom.is_empty:
        return
    if geom.geom_type == "Polygon":
        yield geom
    elif hasattr(geom, "geoms"):
        for child in geom.geoms:
            yield from polygons(child)


def encode(geom):
    """Oriented, canonical rings in local centimetres. Keep courtyards."""
    faces = []
    for poly in polygons(sh.normalize(sh.set_precision(geom, 0.01))):
        if poly.area < 0.01:
            continue
        faces.append(
            [
                np.rint(np.asarray(r.coords)[:-1] * 100).astype(int).ravel().tolist()
                for r in [poly.exterior, *poly.interiors]
            ]
        )
    return sorted(faces)


def decode(rings):
    points = [np.asarray(r).reshape(-1, 2) / 100 for r in rings]
    return sh.Polygon(points[0], points[1:])


def relief(x, z):
    # Snap to the coarse mesh. Keep a 256 m transition around the playable block.
    cx, cz = round(x / 64) * 64, round(z / 64) * 64
    lon, lat = cx / 111000 - 74.1, 4.63 - cz / 110600
    a, b = 512 / 111000, 512 / 110600
    service = (
        GIS
        + "/image/rest/services/Imagenes/modelodigitalterreno2025funcion/ImageServer/exportImage"
    )
    response = requests.get(
        service,
        params={
            "bbox": f"{lon - a},{lat - b},{lon + a},{lat + b}",
            "bboxSR": 4326,
            "imageSR": 4326,
            "size": "512,512",
            "format": "tiff",
            "pixelType": "F32",
            "interpolation": "RSP_BilinearInterpolation",
            "adjustAspectRatio": "false",
            "f": "image",
        },
        timeout=45,
    )
    response.raise_for_status()
    with Image.open(BytesIO(response.content)) as im:
        data = np.asarray(im, dtype=float)
    if data.shape != (512, 512) or not np.all((2500 < data) & (data < 3155)):
        raise ValueError("Invalid or missing terrain samples")
    # Filter the two-metre samples before decimating to the shared 8 m mesh.
    coords = np.linspace(-0.5, 511.5, 129)
    grid = map_coordinates(
        gaussian_filter(data, 1.7),
        np.meshgrid(coords, coords, indexing="ij"),
        order=1,
        mode="nearest",
    )
    heights = np.rint((grid - 2500) * 100).astype("<u2").tobytes()
    return {
        "west": cx - 512,
        "north": cz - 512,
        "size": 1024,
        "step": 8,
        "revision": digest(heights),
    }, heights


def capture(name, x, z, replace, terrain):
    folder = WORLD / "patches" / name
    meta = SOURCES / (name + ".json")
    if meta.exists() and not replace:
        raise ValueError("This snapshot already exists. Use --refresh to replace it.")
    west, east = [(x + d) / 111000 - 74.1 for d in (-HALF, HALF)]
    north, south = [4.63 - (z + d) / 110600 for d in (-HALF, HALF)]
    params = {
        "SERVICE": "WMS",
        "VERSION": "1.3.0",
        "REQUEST": "GetMap",
        "LAYERS": "orthourbana2025funcion",
        "STYLES": "",
        "CRS": "EPSG:4326",
        "BBOX": f"{south},{west},{north},{east}",
        "WIDTH": PIXELS,
        "HEIGHT": PIXELS,
        "FORMAT": "image/jpeg",
    }
    response = requests.get(AERIAL, params=params, timeout=45)
    response.raise_for_status()
    photo = response.content
    with Image.open(BytesIO(photo)) as im:
        if im.format != "JPEG" or im.size != (PIXELS, PIXELS):
            raise ValueError("Unexpected aerial response")
        im.load()
        # Outside the orthomosaic, the WMS can return a white JPEG with HTTP 200.
        rgb = np.asarray(im)
        if np.mean(np.min(rgb, axis=2) >= 253) > 0.10 or np.std(rgb) < 2:
            raise ValueError(f"Missing aerial coverage at {name}")
    raw = {}
    for layer, number in LAYERS.items():
        params = {
            "geometry": f"{west},{south},{east},{north}",
            "geometryType": "esriGeometryEnvelope",
            "inSR": 4326,
            "outSR": 4326,
            "spatialRel": "esriSpatialRelIntersects",
            "returnGeometry": "true",
            "f": "geojson",
            "outFields": "",
        }
        response = requests.get(f"{MAP}/{number}/query", params=params, timeout=45)
        response.raise_for_status()
        data = response.json()
        if data.get("exceededTransferLimit") or "features" not in data:
            raise ValueError(f"Incomplete map response for {layer}")
        shapes = []
        for f in data["features"]:
            world = sh.transform(
                sh.geometry.shape(f["geometry"]),
                lambda p: (p - [-74.1, 4.63]) * [111000, -110600] - [x, z],
            )
            shapes.extend(
                encode(
                    sh.make_valid(world).intersection(
                        CELL.buffer(8, join_style="mitre")
                    )
                )
            )
        raw[layer] = sorted(shapes)
        print(layer, len(shapes))
    if not raw["road"]:
        raise ValueError("Empty roadway snapshot")
    # Keep the original JPEG as both a locked input and the streamed asset.
    # Archive only geometry from the feature service, never municipal identifiers.
    vectors = gzip.compress(canonical(raw), mtime=0)
    record = {
        "x": x,
        "z": z,
        "size": SIZE,
        "photo": digest(photo),
        "geometry": digest(vectors),
    }
    if terrain or (meta.exists() and "terrain" in json.loads(meta.read_bytes())):
        record["terrain"], heights = relief(x, z)
    folder.mkdir(parents=True, exist_ok=True)
    if "terrain" in record:
        (folder / "terrain.bin").write_bytes(heights)
    SOURCES.mkdir(exist_ok=True)
    (folder / "aerial.jpg").write_bytes(photo)
    meta.with_suffix(".json.gz").write_bytes(vectors)
    meta.write_bytes(canonical(record))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--capture", metavar="CELL")
    cli.add_argument("--center", nargs=2, type=float, metavar=("X", "Z"))
    cli.add_argument(
        "--terrain",
        action="store_true",
        help="Include a 1 km elevation grid for hilly areas",
    )
    cli.add_argument(
        "--grid",
        nargs=2,
        type=int,
        metavar=("COLUMNS", "ROWS"),
        help="Extend east and south from the first cell. Resume frozen cells by default.",
    )
    cli.add_argument("--refresh", action="store_true")
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    if args.capture:
        if (
            not re.fullmatch("[a-z0-9-]+", args.capture)
            or not args.center
            or args.check
        ):
            cli.error("Supply a lowercase cell name and --center X Z without --check")
        cols, rows = args.grid or (1, 1)
        if min(cols, rows) < 1 or not np.isfinite(args.center).all():
            cli.error("Expected a finite centre and a positive grid size")
        saved = {
            path.stem: json.loads(path.read_bytes()) for path in SOURCES.glob("*.json")
        }
        jobs = []
        for row in range(rows):
            for col in range(cols):
                name = (
                    args.capture if not (col or row) else f"{args.capture}-{col}-{row}"
                )
                x, z = args.center[0] + col * SIZE, args.center[1] + row * SIZE
                old = saved.get(name)
                if old and (old["x"], old["z"]) != (x, z):
                    cli.error(f"{name} is already bound to another centre")
                if old and args.grid and not args.refresh:
                    continue
                if any(
                    k != name and abs(x - v["x"]) < SIZE and abs(z - v["z"]) < SIZE
                    for k, v in saved.items()
                ):
                    cli.error(f"{name} would overlap an existing cell")
                jobs.append(
                    (name, x, z, args.terrain and col % 2 == 0 and row % 2 == 0)
                )
        for name, x, z, terrain in jobs:
            capture(name, x, z, args.refresh, terrain)
    elif args.center or args.refresh or args.terrain or args.grid:
        cli.error("Use --capture with --center or --refresh")
    build(args.check)


def cross_sections(road, a, direction, normal, length, half):
    """Sample the paved width on both sides of a routing segment every four metres."""
    samples = np.linspace(0, length, int(np.ceil(length / 4)) + 1)
    known = []
    for d in samples:
        p = a + d * direction
        across = sh.LineString([p - normal * 14, p + normal * 14])
        for section in sh.get_parts(road.intersection(across)):
            if section.is_empty or section.geom_type != "LineString":
                continue
            middle = (np.asarray(section.centroid.coords[0]) - p) @ normal
            width = section.length
            # Skip intersections and slip roads. Interpolate the nearest
            # reliable curb measurements through those openings instead.
            if abs(middle) <= min(3.5, width / 2) and 4.4 <= width <= half * 2 + 2.2:
                known.append((d, middle, width / 2))
                break
    if known:
        d, offsets, widths = np.transpose(known)
        return samples, np.interp(samples, d, offsets), np.interp(samples, d, widths)
    return samples, np.zeros_like(samples), np.full_like(samples, half)


def add_markings(lines, samples, mid, widths, a, direction, normal, length, flags):
    def point(d, fraction=0):
        offset = np.interp(d, samples, mid + fraction * widths)
        return a + direction * d + normal * offset

    if length < 8:
        return
    if flags & 1:
        for fraction in [-1 / 3, 1 / 3] if np.median(widths) >= 4.75 else [0]:
            for t in np.arange(2, length - 3, 8):
                lines[0].append(
                    sh.LineString([point(t, fraction), point(t + 3.4, fraction)])
                )
    else:
        lines[1].append(
            sh.LineString([point(t) for t in np.linspace(3, length - 3, len(samples))])
        )


def paint(road, x, z, network):
    """Use the same measured cross sections for traffic and inferred lane paint."""
    start = 4 + struct.unpack_from("<I", network)[0]
    ways = np.frombuffer(network, "<i2", offset=start).reshape(-1, 6)
    ends = ways[:, :4].reshape(-1, 2, 2) * 0.5 - [x, z]
    near = ((ends.min(axis=1) <= HALF + 5) & (ends.max(axis=1) >= -HALF - 5)).all(
        axis=1
    )
    lines = [[], []]
    lanes = {}
    for key in np.flatnonzero(near):
        a, b = ends[key]
        packed = int(ways[key, 5])
        flags = packed >> 8
        half = (packed & 255) * 0.5
        length = np.linalg.norm(b - a)
        if flags & 6 or half < 3.25 or length < 1:
            continue
        direction = (b - a) / length
        normal = np.array([-direction[1], direction[0]])
        samples, mid, widths = cross_sections(road, a, direction, normal, length, half)
        lanes[int(key)] = (
            np.rint(np.column_stack([mid, widths]) * 100).astype(int).ravel().tolist()
        )

        add_markings(lines, samples, mid, widths, a, direction, normal, length, flags)
    inside = road.buffer(-1.15)
    return [
        sh.union_all(group).buffer(0.095, cap_style="flat").intersection(inside)
        for group in lines
    ], lanes


def compile_cell(raw, x, z, network):
    # Merge adjacent records before clipping to avoid drawing a curb at
    # every parcel boundary or at a cell seam. Resolve overlaps by priority.
    layers = {
        k: sh.union_all([decode(p) for p in raw[k]], grid_size=0.01) for k in LAYERS
    }
    median = layers["median"]
    road = layers["road"].difference(median)
    walk = layers["walk"].difference(road.union(median))
    (white, yellow), lanes = paint(road, x, z, network)
    shapes = [road, walk, median, white, yellow]
    return {"layers": [encode(g.intersection(CELL)) for g in shapes], "lanes": lanes}


def build(check):
    index = []
    network = (WORLD / "streets.bin").read_bytes()

    def emit(path, data):
        if check:
            if not path.exists() or path.read_bytes() != data:
                raise ValueError(f"Stale output: {path}")
        else:
            path.write_bytes(data)

    # Preserve the hand-modelled park and reject incompatible elevation grids.
    grids = [sh.box(5504, -5440, 6016, -4928)]
    for path in sorted(SOURCES.glob("*.json")):
        name = path.stem
        meta = json.loads(path.read_bytes())
        x, z = meta["x"], meta["z"]
        folder = WORLD / "patches" / name
        photo = (folder / "aerial.jpg").read_bytes()
        vectors = path.with_suffix(".json.gz").read_bytes()
        if (
            meta["size"] != SIZE
            or digest(photo) != meta["photo"]
            or digest(vectors) != meta["geometry"]
        ):
            raise ValueError(f"Source snapshot changed: {name}")
        if any(abs(x - p["x"]) < SIZE and abs(z - p["z"]) < SIZE for p in index):
            raise ValueError(f"Overlapping cells at {name}")
        layers = compile_cell(json.loads(gzip.decompress(vectors)), x, z, network)
        result = canonical(layers)
        emit(folder / "surface.json", result)
        entry = {
            "id": name,
            "x": x,
            "z": z,
            "size": SIZE,
            "revision": digest(photo + result)[:16],
        }
        if "terrain" in meta:
            g = meta["terrain"]
            if digest((folder / "terrain.bin").read_bytes()) != g["revision"]:
                raise ValueError(f"Terrain snapshot changed: {name}")
            west, north, size = g["west"], g["north"], g["size"]
            bounds = sh.box(west, north, west + size, north + size)
            if any(bounds.intersection(previous).area for previous in grids):
                raise ValueError(f"Overlapping terrain grids at {name}")
            grids.append(bounds)
            entry["terrain"] = g
        index.append(entry)
        print(
            name,
            "m²",
            {
                k: round(sum(decode(p).area for p in layer))
                for k, layer in zip(LAYERS, layers["layers"])
            },
        )
    emit(INDEX, canonical(index))


if __name__ == "__main__":
    main()
