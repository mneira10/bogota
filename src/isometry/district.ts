import { interpolate, sites } from '../geography.ts'

export const park = sites.find((site) => site.id === 'parque93')!
export const half = 250
export const survey = { x: 5376, z: -5568, step: 4, stride: 193 }
export type District = {
  tiles: { id: number; values: number[] }[]
  streets: number[]
  heights: number[]
  trees: number[][]
}

export function elevation(data: District) {
  const { x, z, stride, step } = survey
  const grid = Float32Array.from(data.heights, (cm) => 2500 + cm / 100)
  const sample = (v: number) => Math.max(0, Math.min(stride - 1, v / step))
  return (east: number, south: number) => interpolate(grid, stride, sample(east - x), sample(south - z))
}

const c = Math.cos(park.rotation),
  s = Math.sin(park.rotation)
export function world(u: number, v: number) {
  return { x: park.x + c * u + s * v, z: park.z - s * u + c * v }
}

export function local(x: number, z: number) {
  return { u: c * (x - park.x) - s * (z - park.z), v: s * (x - park.x) + c * (z - park.z) }
}

export function radius(x: number, z: number) {
  const { u, v } = local(x, z)
  return Math.max(Math.abs(u), Math.abs(v))
}

// Omit whole parcels at the edge of the model. Retain the original tile
// offsets so the survey, parcel uses and modeled fronts stay in register.
export function inside(data: Int16Array, start: number) {
  const count = data[start + 1] & 32767
  for (let i = start + 2; i < start + 2 + count * 2; i += 2) {
    if (radius(data[i] / 2, data[i + 1] / 2) > half - 1) return false
  }
  return true
}
