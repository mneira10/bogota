import { cellSize, interpolate, parkGrid, sites } from '../geography.ts'

export const half = 250
export type DistrictId = 'parque93' | 'usaquen'
export type District = {
  id: DistrictId
  tiles: { id: number; values: number[] }[]
  streets: number[]
  heights: number[]
  trees: number[][]
}

// Each local square is aligned to its own streets. In Usaquén the church
// faces +v (west), and Carrera 6A heads north along -u.
function layout(id: DistrictId) {
  const park = sites.find((site) => site.id === id)!
  const c = Math.cos(park.rotation),
    s = Math.sin(park.rotation)
  const step = id === 'parque93' ? parkGrid.step : cellSize
  // Enclose all four corners and align the mesh to the elevation grid.
  const start = (v: number) => (Math.round(v / cellSize) - 6) * cellSize
  const survey = { x: start(park.x), z: start(park.z), step, stride: (12 * cellSize) / step + 1 }

  function world(u: number, v: number) {
    return { x: park.x + c * u + s * v, z: park.z - s * u + c * v }
  }
  function local(x: number, z: number) {
    return { u: c * (x - park.x) - s * (z - park.z), v: s * (x - park.x) + c * (z - park.z) }
  }
  function radius(x: number, z: number) {
    const { u, v } = local(x, z)
    return Math.max(Math.abs(u), Math.abs(v))
  }
  // Omit whole parcels at the edge of the model. Retain the original tile
  // offsets so the survey, parcel uses and modeled fronts stay in register.
  function inside(data: Int16Array, start: number) {
    const count = data[start + 1] & 32767
    for (let i = start + 2; i < start + 2 + count * 2; i += 2) {
      if (radius(data[i] / 2, data[i + 1] / 2) > half - 1) return false
    }
    return true
  }
  return { id, park, survey, world, local, radius, inside }
}

export const layouts = { parque93: layout('parque93'), usaquen: layout('usaquen') }
export type Layout = ReturnType<typeof layout>

export function elevation(data: District) {
  const { x, z, stride, step } = layouts[data.id].survey
  const grid = Float32Array.from(data.heights, (cm) => 2500 + cm / 100)
  const sample = (v: number) => Math.max(0, Math.min(stride - 1, v / step))
  return (east: number, south: number) => interpolate(grid, stride, sample(east - x), sample(south - z))
}
