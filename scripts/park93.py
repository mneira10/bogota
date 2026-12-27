"""Resample Bogotá's 2025 bare-earth grid for the park and adjacent streets."""

from io import BytesIO
from pathlib import Path
import sys
import numpy as np
from PIL import Image
import requests
from scipy.ndimage import gaussian_filter, map_coordinates

service = (
    "https://serviciosgis.catastrobogota.gov.co/image/rest/services/"
    "Imagenes/modelodigitalterreno2025funcion/ImageServer/exportImage"
)
cx, cz = 5740, -5173


def fetch():
    x, z = cx / 111000 - 74.1, 4.63 - cz / 110600
    a, b = 320 / 111000, 320 / 110600
    response = requests.get(
        service,
        params=dict(
            bbox=f"{x-a},{z-b},{x+a},{z+b}",
            bboxSR=4326,
            imageSR=4326,
            size="640,640",
            format="tiff",
            pixelType="F32",
            interpolation="RSP_NearestNeighbor",
            adjustAspectRatio="false",
            f="image",
        ),
        timeout=45,
    )
    response.raise_for_status()
    return response.content


# A cached 640 m export can be supplied instead of contacting the service.
with Image.open(Path(sys.argv[1]) if len(sys.argv) > 1 else BytesIO(fetch())) as source:
    h = np.array(source, dtype=float)
    if h.shape != (640, 640) or not np.all((2500 < h) & (h < 2650)):
        raise ValueError("Expected a 640 × 640 numerical ground raster")

# The new grid ends on whole 64 m cells. Smooth before decimating, avoiding
# abrupt jumps at individual kerbs and unresolved building edges.
x, z = np.meshgrid(np.arange(5504, 6017, 4), np.arange(-5440, -4927, 4))
grid = map_coordinates(gaussian_filter(h, 3), [319.5 + z - cz, 319.5 + x - cx], order=1)
np.rint((grid - 2500) * 100).astype("<u2").tofile("public/world/north/ground93.bin")
