# Bogotá Flight Simulator

Explore Bogotá in a yellow prop plane, drive a taxi along Avenida Calle 26, or step out and walk around Plaza de Usaquén. The map offers 18 landmark starts in all three modes. Discoveries are saved locally on the device.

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
| Climb or descend in flight | W or S |
| Bank into a turn | A or D, or the left and right arrow keys |
| Increase or reduce throttle | Up or down arrow |
| Fly a loop | L |
| Cycle through chase, wide and first-person views | C |
| Look around | Drag the scene |
| City map and landmark starts | M |
| Reset to downtown | R |
| Toggle engine audio, instruments or fullscreen | U, I or F |
| Controls | H |

On touchscreens, use the left stick to steer. The + and − buttons adjust throttle in flight or move forward and back on the ground. Tap the footprints or car button to leave or return to your taxi. Drag to look around.

The minimap highlights your street in gold and labels nearby roads. In flight it shows a named road beneath you. On the ground, “Near” marks a street a short distance away. When you leave the street for a plaza or park, the caption can show the landmark name.

Use the clock to preview any time, including sunset and night. Selecting a time freezes the clock. Enable the cycle to advance one day every 12 minutes of simulation time.

## Northern neighborhoods and bridges

Select **Walk**, open the map and choose **North**. Plaza de Usaquén opens on the path facing Santa Bárbara. The western court and restaurant awnings are behind you. Parque de la 93 opens on the west terrace facing the lawn, palms and play area. Switch to **Fly** and choose either site to see the roofs from above.

The simulator loads a 640 m square of aerial photography near each park. Building use comes from district records for each lot. The positions of individual entrances, storefronts, materials and signs are interpretations. If the photos are unavailable the original procedural surfaces remain visible.

Avenida Calle 116 crosses over Avenida Carrera 9 southwest of Plaza de Usaquén. The road network uses mapped bridge tags with estimated decks 6.4 m above the terrain and smooth approach ramps extending up to 76 m along connecting streets. Pier locations are decorative. Tunnels and stacked interchanges are simplified.

## Flight and runway practice

Select **El Dorado** or **Fly** for a runway start. Hold the up arrow or + for throttle and lift the nose with W or the stick at 94 km/h. The assisted landing starts on final for 14R. Leave the controls neutral to follow it to touchdown, then hold the down arrow or − to brake. Pull up or add full power on approach to go around. Both ends of both runways also accept a low, aligned approach from free flight at half throttle or less.

Clearance assist looks ahead along the flight path and into turns. It rounds off the climb above a roof and slows forward travel on a very late approach. If a loop would intersect a building, it stays in normal flight. The plane turns back toward the city at the edge of the play area, which spans 22 km east to west and 22.75 km north to south.

Open the map with **M** or tap the minimap. Choose **North** to fly toward North Point, Templo de Bogotá, Unicentro, Plaza de Usaquén, Parque de la 93 or Basílica de Lourdes. The **West** filter includes El Dorado airport, the Simón Bolívar park lake, Biblioteca Virgilio Barco, the Salitre Mágico Ferris wheel, El Campín stadium and the nearby concert arena. **Central** covers the original downtown sights and the two hilltop sanctuaries. Tap a pin or its name to start nearby in the current mode. For locations high on the hills, the taxi starts on the nearest suitable road. On foot you can start on the landmark grounds.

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

The terrain script fetches Mapzen tiles. The buildings script extracts floor counts and oriented bounds. The city script samples one representative building per grid cell, draws the ground and map, and places trees. The roads script simplifies OSM streets, preserves junctions and encodes road names, approximate widths, directions and busways. The volumes script reads the same cadastral source and the finished street network. Run it from the repository root with Node available. It trims street and landmark clearances, simplifies the outlines to half-metre coordinates and groups parts by floor count. Each 768 m tile retains courtyard holes and separate roof levels. Five-storey and taller parts ship in `skyline.bin`. Nine adjacent low-rise tiles share one gzip-compressed file in `blocks/`.

The shapes, heights and terrain are approximate. The façade materials, rooftop fittings, balconies and lighting are artistic interpretations. The downtown models use the [196 m height for Torre Colpatria](https://visitbogota.co/es/que-hacer-en-bogota/cultura/torre-colpatria) and the [216 m and 167 m heights for BD Bacatá](https://www.skyscrapercenter.com/complex/637). This is a game, unsuitable for real navigation.

## Credits

The Santa Bárbara model in `src/usaquen.ts` uses [a view across the square](https://www.civitatis.com/es/bogota/visita-guiada-usaquen/) and [a photograph of the church entrance](https://www.besabine.com/en/things-to-do-in-bogota-go-off-the-beaten-path-and-visit-usaquen/) as visual references. The game includes original geometry and procedural materials.

Source code is released under the [MIT license](LICENSE). Separate terms apply to the geographic data. See [data credits](public/credits.html) for transformations and licenses.

- [Construcción. Bogotá D.C.](https://datosabiertos.bogota.gov.co/dataset/construccion), Unidad Administrativa Especial de Catastro Distrital (UAECD), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), via BBBike.
- SRTM data courtesy of the U.S. Geological Survey, via [Mapzen terrain tiles on AWS](https://registry.opendata.aws/terrain-tiles/).
