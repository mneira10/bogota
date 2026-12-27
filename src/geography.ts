// Local Cartesian coordinates in metres. X east, Z south, Y above sea level.
export const mapRadius = 12288
export const gridSize = 641
export const cellSize = 64
export const sites = [
  {
    id: 'monserrate',
    name: 'Monserrate',
    x: 4948,
    z: 2696,
    rotation: -1.85,
    height: 65,
    radius: 84,
    scale: 1.46,
  },
  {
    id: 'colpatria',
    name: 'Torre Colpatria',
    x: 3303,
    z: 2102,
    rotation: -0.36,
    height: 212,
    radius: 45,
    scale: 1.1,
  },
  {
    id: 'bolivar',
    name: 'Plaza de Bolívar',
    x: 2684,
    z: 3533,
    rotation: -1.96,
    height: 54,
    radius: 115,
    scale: 1,
  },
  {
    id: 'stadium',
    name: 'El Campín',
    x: 2486,
    z: -1765,
    rotation: -0.16,
    height: 48,
    radius: 130,
    scale: 1.08,
  },
  { id: 'bacata', name: 'BD Bacatá', x: 3311, z: 2769, rotation: -0.54, height: 240, radius: 66, scale: 1 },
  {
    id: 'plazaToros',
    name: 'La Santamaría',
    x: 3530,
    z: 1915,
    rotation: -0.34,
    height: 25,
    radius: 62,
    scale: 1,
  },
  {
    id: 'guadalupe',
    name: 'Cerro de Guadalupe',
    x: 5042,
    z: 4266,
    rotation: -1.78,
    height: 36,
    radius: 58,
    scale: 1.5,
  },
] as const

export type Site = (typeof sites)[number]

export function makeElevation(data: ArrayBuffer) {
  const raw = new Uint16Array(data)
  if (raw.length !== gridSize * gridSize) throw Error('Incomplete terrain')
  const heights = Float32Array.from(raw, (y) => y + Math.max(0, y - 2630) * 0.24)
  // Sample the same two triangles per grid cell as the terrain renderer.
  function ground(x: number, z: number) {
    const u = Math.min(gridSize - 1.001, Math.max(0, x / cellSize + 320))
    const v = Math.min(gridSize - 1.001, Math.max(0, z / cellSize + 320))
    const a = Math.floor(u),
      b = Math.floor(v)
    const i = b * gridSize + a
    const dx = u - a,
      dz = v - b
    const h00 = heights[i],
      h01 = heights[i + gridSize]
    const h10 = heights[i + 1],
      h11 = heights[i + gridSize + 1]
    return dx + dz <= 1
      ? h00 + dx * (h10 - h00) + dz * (h01 - h00)
      : h11 + (1 - dx) * (h01 - h11) + (1 - dz) * (h10 - h11)
  }
  // Level the mesh beneath each landmark. Otherwise the coarse elevation
  // grid can cover a plaza or leave a terrace jutting out of the hillside.
  for (const site of sites) {
    const base = ground(site.x, site.z)
    const x0 = Math.round(site.x / cellSize),
      z0 = Math.round(site.z / cellSize)
    for (let x = x0 - 4; x <= x0 + 4; x++) {
      for (let z = z0 - 4; z <= z0 + 4; z++) {
        const d = Math.hypot(x * cellSize - site.x, z * cellSize - site.z)
        const weight = Math.max(0, Math.min(1, (site.radius + 116 - d) / 72))
        const i = (z + 320) * gridSize + x + 320
        heights[i] += (base - heights[i]) * weight
      }
    }
  }
  return ground
}
export type Ground = ReturnType<typeof makeElevation>
