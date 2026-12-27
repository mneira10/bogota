# Bogotá Flight Simulator

Explore Bogotá in a yellow prop plane, from the towers of Centro Internacional to the summit of Monserrate. Take a free flight, fly a loop, or open the map to start near one of 18 landmarks. Discoveries are saved locally on the device.

## Run

Use Node.js 24 or newer and a WebGL 2 browser.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

Vite outputs a static site in `dist/`. No API key, backend or live tile service is required. Vercel can deploy the project with its Vite preset.

## Fly

| Action | Control |
| --- | --- |
| Start, pause or resume | Space |
| Climb or descend | W or S |
| Bank into a turn | A or D, or the left and right arrow keys |
| Increase or reduce throttle | Up or down arrow |
| Fly a loop | L |
| Cycle through chase, wide and pilot views | C |
| Look around | Drag the scene |
| City map and landmark starts | M |
| Reset to downtown | R |
| Toggle engine audio, instruments or fullscreen | U, I or F |
| Controls | H |

On touchscreens, tap Start flight and use the left stick to steer. The + and − buttons adjust speed. Clearance assist lifts the plane over obstacles. It turns back toward the city at the edge of the play area, which spans 22 km east to west and 22.75 km north to south.

Open the map with **M** or tap the minimap. Choose **North** to fly toward North Point, Templo de Bogotá, Unicentro, Plaza de Usaquén, Parque de la 93 or Basílica de Lourdes. The **West** filter includes El Dorado airport, the Simón Bolívar park lake, Biblioteca Virgilio Barco, the Salitre Mágico Ferris wheel El Campín stadium and the nearby concert arena. **Central** covers the original downtown sights and the two hilltop sanctuaries. Tap a pin or its name to fly there.

## Project layout

- `src/geography.ts` defines the shared coordinate system, landmarks and terrain sampler. One unit is one metre. X points east, Z south and Y up, with a horizontal origin at 4.63° N, 74.1° W.
- `src/city.ts`, `src/terrain.ts`, `src/landmarks.ts` and `src/sky.ts` render the world. The building and tree batches are culled by distance and view.
- `src/flight.ts` handles aircraft movement. The controller only needs terrain and obstacle heights, so future movement modes can reuse the world. The current ground artwork is optimized for the air. Street-level play will need more detailed geometry and collision data.
- `src/scene.ts` assembles the renderer and camera. `src/main.ts` connects input, simulation and audio. `src/hud.ts` draws navigation and instruments.
- `tests/` exercises motion, loop recovery, clearance, boundary turns, landmark starts and the data files.

## Rebuild the city data

The files in `public/world/` are ready to use. To regenerate them, install the packages in `scripts/requirements.txt` into a Python 3.12 environment. Download the [UAECD November 2026 construction shapefile](https://datosabiertos.bogota.gov.co/dataset/397ccbd8-e2c5-4700-b90e-b68d101ab0c5/resource/373d143b-e52c-4649-bd74-34320de34cab/download/const.shp.11.26.zip) and extract its contents into a scratch directory outside the repository. Save the [BBBike Bogotá PBF](https://download.bbbike.org/osm/bbbike/Bogota/Bogota.osm.pbf) as `bogota.osm.pbf` there. The BBBike extract changes over time.

```sh
python scripts/terrain.py /path/to/scratch
python scripts/buildings.py /path/to/scratch
python scripts/city.py /path/to/scratch
```

The terrain script fetches Mapzen tiles. The buildings script extracts floor counts and oriented bounds. The city script samples one representative building per grid cell, draws the ground and map, and places trees. The resulting shapes, heights and terrain are approximate. This is a game, unsuitable for real navigation.

## Credits

Source code is released under the [MIT license](LICENSE). Separate terms apply to the geographic data. See [data credits](public/credits.html) for transformations and licenses.

- [Construcción. Bogotá D.C.](https://datosabiertos.bogota.gov.co/dataset/construccion), Unidad Administrativa Especial de Catastro Distrital (UAECD), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), via BBBike.
- SRTM data courtesy of the U.S. Geological Survey, via [Mapzen terrain tiles on AWS](https://registry.opendata.aws/terrain-tiles/).
