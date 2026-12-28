import patches from './patches.json' with { type: 'json' }
import type { LandmarkId } from './landmarks.ts'

// Local Cartesian coordinates in metres. X east, Z south, Y above sea level.
export const mapRadius = 12288
export const gridSize = 641
export const cellSize = 64
export const regions = ['Central', 'North', 'West'] as const
export type Region = (typeof regions)[number]

export type Site = {
  id: LandmarkId
  name: string
  region: Region
  x: number
  z: number
  rotation: number
  height: number
  scale: number
  // World-space clearance around the model, aligned with its local axes.
  footprint: [width: number, depth: number]
  // Disjoint modelled plots, in local metres, when public roads cross the site.
  plots?: [x: number, z: number, width: number, depth: number][]
  heading: number
  approachDistance?: number
}

export const sites: Site[] = [
  {
    id: 'monserrate',
    name: 'Monserrate',
    region: 'Central',
    x: 4948,
    z: 2696,
    rotation: -1.85,
    height: 65,
    scale: 1.46,
    footprint: [150, 176],
    heading: 112,
  },
  {
    id: 'colpatria',
    name: 'Torre Colpatria',
    region: 'Central',
    x: 3303,
    z: 2102,
    rotation: -0.36,
    height: 196,
    scale: 1,
    footprint: [90, 90],
    heading: 112,
  },
  {
    id: 'bolivar',
    name: 'Plaza de Bolívar',
    region: 'Central',
    x: 2684,
    z: 3533,
    rotation: -1.96,
    height: 54,
    scale: 1,
    footprint: [180, 220],
    heading: 112,
  },
  {
    id: 'bacata',
    name: 'BD Bacatá',
    region: 'Central',
    x: 3311,
    z: 2769,
    rotation: -0.54,
    height: 216,
    scale: 1,
    footprint: [132, 92],
    heading: 112,
  },
  {
    id: 'plazaToros',
    name: 'La Santamaría',
    region: 'Central',
    x: 3530,
    z: 1915,
    rotation: -0.34,
    height: 25,
    scale: 1,
    footprint: [124, 124],
    heading: 112,
  },
  {
    id: 'guadalupe',
    name: 'Cerro de Guadalupe',
    region: 'Central',
    x: 5042,
    z: 4266,
    rotation: -1.78,
    height: 36,
    scale: 1.5,
    footprint: [116, 116],
    heading: 112,
  },
  {
    id: 'northPoint',
    name: 'North Point',
    region: 'North',
    x: 8482,
    z: -11303,
    rotation: 0.25,
    height: 188,
    scale: 1,
    footprint: [124, 242],
    heading: 80,
  },
  {
    id: 'templo',
    approachDistance: 900,
    name: 'Templo de Bogotá',
    region: 'North',
    x: 4859,
    z: -8603,
    rotation: 1.42,
    height: 78,
    scale: 1,
    footprint: [136, 166],
    heading: 280,
  },
  {
    id: 'unicentro',
    name: 'Unicentro',
    region: 'North',
    x: 6480,
    z: -8006,
    rotation: -1.52,
    height: 48,
    scale: 1,
    footprint: [368, 254],
    heading: 67,
  },
  {
    id: 'usaquen',
    approachDistance: 900,
    name: 'Plaza de Usaquén',
    region: 'North',
    x: 7664,
    z: -7207,
    rotation: -2,
    height: 30,
    scale: 1,
    footprint: [96, 172],
    plots: [
      [0, -1, 66, 62],
      [-6, -64, 74, 40],
    ],
    heading: 100,
  },
  {
    id: 'parque93',
    approachDistance: 900,
    name: 'Parque de la 93',
    region: 'North',
    x: 5740,
    z: -5173,
    rotation: -0.49,
    height: 25,
    scale: 1,
    footprint: [176, 86],
    heading: 30,
  },
  {
    id: 'lourdes',
    approachDistance: 900,
    name: 'Basílica de Lourdes',
    region: 'North',
    x: 4140,
    z: -2160,
    rotation: -1.77,
    height: 78,
    scale: 1.1,
    footprint: [132, 175],
    heading: 100,
  },
  {
    id: 'stadium',
    name: 'El Campín',
    region: 'West',
    x: 2486,
    z: -1765,
    rotation: -0.16,
    height: 48,
    scale: 1.08,
    footprint: [218, 264],
    heading: 112,
  },
  {
    id: 'arena',
    approachDistance: 900,
    name: 'El Corazón de Bogotá Arena',
    region: 'West',
    x: 2517,
    z: -2130,
    rotation: -0.16,
    height: 43,
    scale: 1,
    footprint: [164, 164],
    heading: 123,
  },
  {
    id: 'virgilio',
    approachDistance: 900,
    name: 'Biblioteca Virgilio Barco',
    region: 'West',
    x: 1283,
    z: -2988,
    rotation: 0,
    height: 26,
    scale: 1,
    footprint: [232, 232],
    heading: 30,
  },
  {
    id: 'simon',
    name: 'Parque Simón Bolívar',
    region: 'West',
    x: 600,
    z: -3060,
    rotation: 0,
    height: 37,
    scale: 1,
    footprint: [720, 944],
    heading: 76,
  },
  {
    id: 'salitre',
    name: 'Salitre Mágico',
    region: 'West',
    x: 1010,
    z: -4240,
    rotation: 0,
    height: 90,
    scale: 1,
    footprint: [330, 310],
    heading: 16,
  },
  {
    id: 'dorado',
    name: 'Aeropuerto El Dorado',
    region: 'West',
    x: -4602,
    z: -7463,
    rotation: -0.65,
    height: 89,
    scale: 1,
    footprint: [960, 470],
    heading: 56,
  },
]

// A street destination must not clear the surrounding buildings, level
// terrain, or cut a hole in the traffic network like a modeled landmark.
export type Destination = Omit<Site, 'id'> & { id: string; approachHeight?: number }
const crossing = patches.find((p) => p.id === 'calle146')!
export const destinations: Destination[] = [
  ...sites,
  {
    id: crossing.id,
    x: crossing.x,
    z: crossing.z,
    name: 'Calle 146 × Carrera 7',
    region: 'North',
    rotation: 0,
    scale: 1,
    height: 4,
    footprint: [0, 0],
    heading: 17,
    approachDistance: 415,
    approachHeight: 188,
  },
]

// Use the same rotated footprint to level terrain, clear procedural buildings
// and keep the aircraft above even the outer ends of a long terminal.
export function footprintOf(site: Site) {
  const width = site.footprint[0] / 2,
    depth = site.footprint[1] / 2
  const cos = Math.cos(site.rotation),
    sin = Math.sin(site.rotation)
  const radius = Math.hypot(width, depth)
  function distance(x: number, z: number) {
    const dx = x - site.x,
      dz = z - site.z
    return Math.max(Math.abs(dx * cos - dz * sin) - width, Math.abs(dx * sin + dz * cos) - depth)
  }
  return { site, radius, distance }
}

// Bounds fall on coarse grid lines so the detail mesh can replace complete
// cells. The same triangle split is used by streets, foundations and movement.
export const parkGrid = { west: 5504, north: -5440, size: 512, step: 4 }
export const terrainCells = patches.flatMap((p) => (p.terrain ? [{ id: p.id, ...p.terrain }] : []))
export const detailGrids = [parkGrid, ...terrainCells]
export function gridSpacing(x0: number, z0: number, x1: number, z1: number) {
  let spacing = cellSize
  for (const { west, north, size, step } of detailGrids) {
    if (x1 >= west && x0 <= west + size && z1 >= north && z0 <= north + size)
      spacing = Math.min(spacing, step)
  }
  return spacing
}

export function interpolate(heights: Float32Array, stride: number, u: number, v: number) {
  const a = Math.min(stride - 2, Math.floor(u)),
    b = Math.min(stride - 2, Math.floor(v))
  const i = b * stride + a,
    dx = u - a,
    dz = v - b
  const h00 = heights[i],
    h01 = heights[i + stride],
    h10 = heights[i + 1],
    h11 = heights[i + stride + 1]
  return dx + dz <= 1
    ? h00 + dx * (h10 - h00) + dz * (h01 - h00)
    : h11 + (1 - dx) * (h01 - h11) + (1 - dz) * (h10 - h11)
}

export function makeElevation(
  data: ArrayBuffer,
  survey?: ArrayBuffer,
  relief: (ArrayBuffer | undefined)[] = [],
) {
  const raw = new Uint16Array(data)
  if (raw.length !== gridSize * gridSize) throw Error('Incomplete terrain')
  const heights = Float32Array.from(raw, (y) => y + Math.max(0, y - 2630) * 0.24)
  // Sample the same two triangles per grid cell as the terrain renderer.
  function ground(x: number, z: number) {
    const u = Math.min(gridSize - 1.001, Math.max(0, x / cellSize + 320))
    const v = Math.min(gridSize - 1.001, Math.max(0, z / cellSize + 320))
    return interpolate(heights, gridSize, u, v)
  }
  // Level the mesh beneath each landmark. Otherwise the coarse elevation
  // grid can cover a plaza or leave a terrace jutting out of the hillside.
  for (const site of sites) {
    if (survey && site.id === 'parque93') continue
    const base = ground(site.x, site.z)
    const footprint = footprintOf(site)
    const range = Math.ceil((footprint.radius + 140) / cellSize)
    const x0 = Math.round(site.x / cellSize),
      z0 = Math.round(site.z / cellSize)
    for (let x = x0 - range; x <= x0 + range; x++) {
      for (let z = z0 - range; z <= z0 + range; z++) {
        const d = footprint.distance(x * cellSize, z * cellSize)
        const weight = Math.max(0, Math.min(1, (136 - d) / 72))
        const i = (z + 320) * gridSize + x + 320
        heights[i] += (base - heights[i]) * weight
      }
    }
  }
  const grids = [survey, ...relief].flatMap((buffer, i) => {
    if (!buffer) return []
    const { west, north, size, step } = detailGrids[i]
    const stride = size / step + 1
    const samples = new Uint16Array(buffer)
    if (samples.length !== stride * stride) throw Error('Incomplete terrain grid')
    const transition = i === 0 ? 112 : 256
    const detail = Float32Array.from(samples, (cm, k) => {
      const u = (k % stride) * step,
        v = Math.floor(k / stride) * step
      const edge = Math.min(u, size - u, v, size - v)
      const t = Math.min(1, edge / transition)
      const base = ground(west + u, north + v)
      return base + (2500 + cm / 100 - base) * t * t * (3 - 2 * t)
    })
    return [{ west, north, size, step, detail, stride }]
  })
  if (!grids.length) return ground
  return (x: number, z: number) => {
    for (const { west, north, size, step, detail, stride } of grids) {
      const u = x - west,
        v = z - north
      if (u > 0 && v > 0 && u < size && v < size) return interpolate(detail, stride, u / step, v / step)
    }
    return ground(x, z)
  }
}
export type Ground = ReturnType<typeof makeElevation>

// Generalized shoreline of Simón Bolívar's lake from the BBBike Bogotá
// extract (© OpenStreetMap contributors, ODbL). Local X/Z in metres.
export const shoreline = [
  [-321, 77],
  [-253, 128],
  [-248, 181],
  [-223, 198],
  [-198, 193],
  [-126, 105],
  [-117, 147],
  [-140, 259],
  [-122, 284],
  [-75, 282],
  [-38, 223],
  [32, 307],
  [65, 400],
  [116, 420],
  [167, 398],
  [187, 360],
  [177, 324],
  [67, 215],
  [27, 143],
  [8, 38],
  [30, -85],
  [134, -227],
  [173, -310],
  [170, -373],
  [140, -419],
  [84, -447],
  [55, -438],
  [56, -406],
  [118, -363],
  [126, -311],
  [70, -261],
  [-1, -279],
  [-20, -262],
  [-18, -169],
  [-59, -69],
  [-127, -96],
  [-161, -91],
  [-206, 17],
  [-279, 36],
]

// A level roof must clear the uphill side of a lot and the footing must
// reach its downhill side. On our piecewise planar terrain the extrema
// occur at box corners, grid vertices or grid edges crossing the boundary.
export function foundation(ground: Ground, x0: number, z0: number, x1: number, z1: number) {
  const center = ground((x0 + x1) * 0.5, (z0 + z1) * 0.5)
  let low = center,
    high = center
  const sample = (x: number, z: number) => {
    const h = ground(x, z)
    low = Math.min(low, h)
    high = Math.max(high, h)
  }
  sample(x0, z0)
  sample(x1, z0)
  sample(x1, z1)
  sample(x0, z1)
  const spacing = gridSpacing(x0, z0, x1, z1)
  const sx = Math.ceil(x0 / spacing) * spacing,
    sz = Math.ceil(z0 / spacing) * spacing
  for (let x = sx; x < x1; x += spacing) {
    sample(x, z0)
    sample(x, z1)
    for (let z = sz; z < z1; z += spacing) sample(x, z)
  }
  for (let z = sz; z < z1; z += spacing) {
    sample(x0, z)
    sample(x1, z)
  }
  for (let k = Math.ceil((x0 + z0) / spacing) * spacing; k < x1 + z1; k += spacing) {
    const a = Math.max(x0, k - z1),
      b = Math.min(x1, k - z0)
    sample(a, k - a)
    sample(b, k - b)
  }
  return { base: Math.max(center, high - 1.25), low }
}
