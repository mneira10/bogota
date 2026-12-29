# Bogotá Flight Simulator

Explore Bogotá in a yellow prop plane, hover over the city in a helicopter, drive a taxi along Avenida Calle 26, or step out and walk around Plaza de Usaquén. The map offers 19 destinations in every mode. Discoveries are saved locally on the device.

## Isometric Bogotá

Explore [Parque de la 93](https://bogota-flight.vercel.app/isometry) or [Parque de Usaquén](https://bogota-flight.vercel.app/isometry/usaquen) on the illustrated maps. Tap the map title to switch neighborhoods. Drag to pan, pinch or scroll to zoom, and use the curved arrows to turn the neighborhood a quarter turn. Tap the target to return to the opening view. On a keyboard, use the arrow keys, + and −, Q and E, and Home.

Each map covers a 500 m square and shares the simulator’s streets, terrain, cadastral buildings and landmark models. Usaquén shows a Sunday market along Carrera 6A. Its court and paths follow the 2025 aerial photograph. Rooftop equipment, plants, people and vehicles are artistic interpretations. See the [data credits](public/credits.html) for sources and licenses.

Vite serves `/isometry` and `/isometry/usaquen` in development and preview and builds `dist/isometry/index.html` alongside the simulator. `build/neighborhood.mjs` extracts the local data from `public/world` at build time. Each map loads only its own neighborhood data. Restart the dev server after regenerating those files. The orthographic renderer in `src/isometry` caches the sunlight and a view of the entire neighborhood, then redraws fine detail after each gesture.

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

## Controls

| Action | Control |
| --- | --- |
| Start, pause or resume | Space |
| Flight options, drive or walk | 1, 2 or 3 |
| Time of day | T |
| Drive or walk forward, brake or reverse | W or S, or up and down arrows |
| Steer or turn on foot | A or D, or left and right arrows |
| Park and walk, or return to your parked taxi | E |
| Run on foot | Hold Shift |
| Climb or descend in the plane | S or W |
| Turn in either aircraft | A or D, or the left and right arrow keys |
| Increase or reduce plane throttle | Up or down arrow |
| Fly a loop in the plane | L |
| Fly the helicopter forward or backward | W or S |
| Climb or descend in the helicopter | Up or down arrow |
| Hover in the helicopter | Release the controls |
| Cycle through chase, wide and first-person views | C |
| Look around | Drag the scene |
| City map and landmark starts | M |
| Reset to downtown | R |
| Toggle engine audio, instruments or fullscreen | U, I or F |
| Controls | H |

On touchscreens, use the left stick to steer. In the plane, pull down to raise the nose and push up to lower it. The + and − buttons adjust throttle in the plane or move forward and back on the ground. In the helicopter, push the stick up to fly forward or pull down to reverse. Hold + to climb or − to descend. Tap the footprints or car button to leave or return to your taxi. Drag to look around.

Choose **Fly → Helicopter** to hover at your current location. You can turn in place, change altitude or drag to frame a view. The camera holds that view until you move forward or backward. Pick a landmark on the map to hover nearby, facing it. Choose **Fly → Free flight** to switch back to the plane.

The minimap highlights your street in gold and labels nearby roads. In flight it shows a named road beneath you. On the ground, “Near” marks a street a short distance away. When you leave the street for a plaza or park, the caption can show the landmark name.

Use the clock to preview any time, including sunset and night. Selecting a time freezes the clock. Enable the cycle to advance one day every 12 minutes of simulation time.

## Northern neighborhoods and bridges

[Fly over Calle 146 × Carrera 7](https://bogota-flight.vercel.app/?site=calle146&mode=fly), [drive south on Séptima](https://bogota-flight.vercel.app/?site=calle146&mode=drive) or [start on the west sidewalk](https://bogota-flight.vercel.app/?site=calle146&mode=walk). The 512 m square is centred on the junction with the southbound carriageway at 4.721243° N, 74.026365° W. Look for the blue roof on the southwest corner and the sports courts to the east.

The simulator projects Bogotá’s 2025 orthophoto onto cadastral roofs and distant ground at 25 cm per pixel. The roadway edges, sidewalks and medians follow IDU polygons. Traffic and lane markings use the OpenStreetMap network with offsets estimated from the pavement. Lane counts, curb heights, trees and façades are approximations. The imagery can include shadows, parked cars and details recorded at a different time from the building survey.

Select **Walk**, open the map and choose **North**. Plaza de Usaquén opens on the path facing Santa Bárbara. The western court and restaurant awnings are behind you. Parque de la 93 opens on the south path beside the west terrace. Walk east past the flower beds and palm garden to the playground, or follow the tactile strip on Calle 93A past the book kiosk. Switch to **Fly** and choose either site to see the roofs from above.

[Walk Calle 93A](https://bogota-flight.vercel.app/?site=parque93&mode=walk&view=calle93a) to start opposite Leños & Carbón and Pesquera Jaramillo. The brick arches, planted wall, inset upper façades and two blue awnings follow the [January 2026 view from the park](https://panoramax.openstreetmap.fr/derivates/fe/04/64/2a/0caa-47b8-a094-982258ffc7c4/sd.jpg). We matched 36 photos to estimate the shape and spacing, then modeled the façades by hand. Doorways and interiors hidden by vehicles are approximate.

Use `?site=parque93&mode=walk` to start at the park. The same link accepts `drive`, `fly` and `helicopter` and any landmark ID in `src/geography.ts`. A link with just a valid site starts a plane flight. Unrecognized values leave the normal start screen in place.

The simulator loads a 640 m square of aerial photography near each park. Building use comes from district records for each lot. The positions of individual entrances, storefronts, materials and signs are interpretations. If the photos are unavailable the original procedural surfaces remain visible.

Avenida Calle 116 crosses over Avenida Carrera 9 southwest of Plaza de Usaquén. The road network uses mapped bridge tags with estimated decks 6.4 m above the terrain and smooth approach ramps extending up to 76 m along connecting streets. Pier locations are decorative. Tunnels and stacked interchanges are simplified.

## Flight and runway practice

Select **El Dorado** or **Fly** for a runway start. Hold the up arrow or + for throttle. At 94 km/h, press S or pull the stick down to lift the nose. The assisted landing starts on final for 14R. Leave the controls neutral to follow it to touchdown, then hold the down arrow or − to brake. Pull back or add full power on approach to go around. Both ends of both runways also accept a low, aligned approach from free flight at half throttle or less.

Clearance assist looks ahead along the flight path and into turns. It rounds off the climb above a roof and slows forward travel on a very late approach. If a loop would intersect a building, it stays in normal flight. The plane turns back toward the city at the edge of the play area, which spans 22 km east to west and 22.75 km north to south.

Open the map with **M** or tap the minimap. Choose **North** to fly toward Calle 146 × Carrera 7, North Point, Templo de Bogotá, Unicentro, Plaza de Usaquén, Parque de la 93 or Basílica de Lourdes. The **West** filter includes El Dorado airport, the Simón Bolívar park lake, Biblioteca Virgilio Barco, the Salitre Mágico Ferris wheel, El Campín stadium and the nearby concert arena. **Central** covers the original downtown sights and the two hilltop sanctuaries. Tap a pin or its name to start nearby in the current mode. For locations high on the hills, the taxi starts on the nearest suitable road. On foot you can start on the landmark grounds.

## Project layout

- `src/geography.ts` defines the shared coordinate system, landmarks and terrain sampler. One unit is one metre. X points east, Z south and Y up, with a horizontal origin at 4.63° N, 74.1° W.
- `src/city.ts`, `src/terrain.ts`, `src/landmarks.ts` and `src/sky.ts` render the world. The building and tree batches are culled by distance and view.
- `src/blocks.ts` and `src/blocks.worker.ts` extrude cadastral footprints and build roofs with courtyard openings or sloping tiles. Foundations extend to the lowest point under the lot. The full skyline is available to the flight controller at startup. Street meshes stream by neighborhood, with simpler buildings covering distant areas and network failures.
- `src/shadows.ts` caches a sunlit depth map for nearby buildings, trees, roads and terrain. The flight view covers a larger area than the street view. Custom shaders share Three.js logarithmic depth with the terrain.
- `src/flight.ts`, `src/runway.ts` and `src/airport.ts` handle the aircraft, runway geometry and assisted approaches.
- `src/streets.ts` clips roads against landmark plots and indexes the remaining segments. `src/roads.ts` joins adjacent curbs and `src/drape.ts` splits the pavement along the terrain triangles. `src/traffic.ts` moves cars and buses along connected segments.
- `src/explore.ts` handles driving, parking and walking. The taxi uses lane alignment and following assistance. Buildings and trees have approximate collision bounds. Traffic is decorative at crossings. `src/bridges.ts` builds railings, fascia panels and piers from the road strip.
- `src/scene.ts` assembles the renderer and camera. `src/main.ts` connects input, simulation and audio. `src/hud.ts` draws navigation and instruments. `src/minimap.ts` matches the player to a street and draws the local road network.
- `tests/` exercises motion, loop recovery, clearance, boundary turns, landmark starts and the data files.
- `src/district.ts` streams the northern surface textures. `src/lotUse.json` indexes the main use, street-level use and wall exposure by tile and record offset. `src/parkTrees.ts` builds leafy crowns around the landmark trees.
- `src/park93.ts` aligns paths, planting and furniture with the shared elevation grid. `src/parkFacades.ts` adds shopfronts, the Salvio balconies and the Portobelo skylight to the streamed buildings.

## Rebuild the city data

The files in `public/world/` are ready to use. To regenerate them, install the packages in `scripts/requirements.txt` into a Python 3.12 environment. Download the [UAECD November 2026 construction shapefile](https://datosabiertos.bogota.gov.co/dataset/397ccbd8-e2c5-4700-b90e-b68d101ab0c5/resource/373d143b-e52c-4649-bd74-34320de34cab/download/const.shp.11.26.zip) and extract its contents into a scratch directory outside the repository. Save the [BBBike Bogotá PBF](https://download.bbbike.org/osm/bbbike/Bogota/Bogota.osm.pbf) as `bogota.osm.pbf` there. The BBBike extract changes over time.

```sh
python scripts/terrain.py /path/to/scratch
python scripts/buildings.py /path/to/scratch
python scripts/city.py /path/to/scratch
python scripts/roads.py /path/to/scratch
python scripts/volumes.py /path/to/scratch
```

After rebuilding the volumes, extract the [November 2026 UAECD Uso table](https://datosabiertos.bogota.gov.co/dataset/5f14e849-322a-4de9-9559-945f7f98fc01/resource/e9f0afaa-6eae-41ac-bde1-1809f600d8fd/download/tuso.dbf.11.26.zip) beside CONST.shp and run `python scripts/districts.py /path/to/scratch`. This refreshes the per-tile lot index and retrieves any missing 2048 × 2048 aerial JPEGs from the 2025 IDECA service. Keep the three Poly Haven textures in `public/world/north`. See [credits](public/credits.html) for sources.

Run `python scripts/park93.py` to regenerate the local terrain from Bogotá’s 2025 elevation service. The optional argument is a cached 640 × 640 numeric TIFF of the same extent. The script smooths the one-metre samples and stores a 129 × 129 grid at four-metre spacing. The game blends the outer 112 m into the rest of the city. After regenerating building tiles, check the parcel offsets in `src/parkFacades.ts` against the current footprints and run `npm test`.

The terrain script fetches Mapzen tiles. The buildings script extracts floor counts and oriented bounds. The city script samples one representative building per grid cell, draws the ground and map, and places trees. The roads script simplifies OSM streets, preserves junctions and encodes road names, approximate widths, directions and busways. The volumes script reads the same cadastral source and the finished street network. Run it from the repository root with Node available. It trims street and landmark clearances, simplifies the outlines to half-metre coordinates and groups parts by floor count. Each 768 m tile retains courtyard holes and separate roof levels. Five-storey and taller parts ship in `skyline.bin`. Nine adjacent low-rise tiles share one gzip-compressed file in `blocks/`.

The shapes, heights and terrain are approximate. The façade materials, rooftop fittings, balconies and lighting are artistic interpretations. The downtown models use the [196 m height for Torre Colpatria](https://visitbogota.co/es/que-hacer-en-bogota/cultura/torre-colpatria) and the [216 m and 167 m heights for BD Bacatá](https://www.skyscrapercenter.com/complex/637). This is a game, unsuitable for real navigation.

### Rebuild the street and aerial patches

With the same Python environment, run these commands from the repository root. Both work offline with the committed street network and snapshots.

```sh
python scripts/patches.py
python scripts/patches.py --check
```

Each capture stores local polygon rings in centimetres under `scripts/patches/`, keeps the JPEG and optional filtered terrain in `public/world/patches/`, and locks their SHA-256 hashes. The builder resolves overlaps, clips lane paint and writes each `surface.json` plus the shared `src/patches.json` registry in a stable order. The check validates the hashes and compares the regenerated bytes. Rebuild the patches if `streets.bin` changes.

The original online capture used `python scripts/patches.py --capture calle146 --center 8173.5 -10091.5 --terrain`. Add `--refresh` only to intentionally update a frozen snapshot. For another location, choose a new lowercase name and use metres east and south from 4.63° N, 74.1° W. Compute X as (longitude + 74.1) × 111000 and Z as (4.63 − latitude) × 110600.

For example, the following adds the two cells directly south of this one. The first centre is the northwest cell. The two grid dimensions count columns east and rows south. Rerunning a grid skips existing captures at the same coordinates.

```sh
python scripts/patches.py --capture septima-sur --center 8173.5 -9579.5 --grid 1 2
```

Up to four nearby photos and street meshes stream together. If loading fails, the ordinary streets stay visible. Use `--terrain` selectively for hills. It adds 1,024 m terrain grids aligned to the coarse mesh with an 8 m sample spacing and a 256 m blend along each edge. These grids load at startup for consistent building foundations and physics. They cannot overlap another elevation survey. See [data credits](public/credits.html) for the source layers.

## Credits

Parque 93 uses [Bogotá’s 2025 ground model](https://datosabiertos.bogota.gov.co/dataset/modelo-digital-de-terreno-de-la-ciudad-de-bogota-ano-2025) and original geometry informed by [the park association’s directory](https://parque93.com/que-hacer/) and [Calle 93A photographs by mapeadora](https://api.panoramax.xyz/api/collections/fa3f5c7b-67c3-46fe-881a-d6c36af77ca2). Neither the experimental 2020 surface estimates nor the reconstructed street cloud ship with the game.

The Santa Bárbara model in `src/usaquen.ts` uses [a view across the square](https://www.civitatis.com/es/bogota/visita-guiada-usaquen/) and [a photograph of the church entrance](https://www.besabine.com/en/things-to-do-in-bogota-go-off-the-beaten-path-and-visit-usaquen/) as visual references. The game includes original geometry and procedural materials.

Source code is released under the [MIT license](LICENSE). Separate terms apply to the geographic data. See [data credits](public/credits.html) for transformations and licenses.

- [Construcción. Bogotá D.C.](https://datosabiertos.bogota.gov.co/dataset/construccion), Unidad Administrativa Especial de Catastro Distrital (UAECD), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), via BBBike.
- SRTM data courtesy of the U.S. Geological Survey, via [Mapzen terrain tiles on AWS](https://registry.opendata.aws/terrain-tiles/).
