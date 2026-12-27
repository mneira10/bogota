import type { Ground } from './geography.ts'

// Local positions of the two runway centerlines in the Bogotá OSM extract.
// The painted designators are magnetic, while the game compass uses map north.
function strip(name: string, reverseName: string, x: number, z: number, endX: number, endZ: number) {
  const length = Math.hypot(endX - x, endZ - z)
  const dx = (endX - x) / length
  const dz = (endZ - z) / length
  const heading = Math.atan2(dx, -dz)
  return {
    name,
    reverseName,
    x,
    z,
    endX,
    endZ,
    length,
    heading,
    dx,
    dz,
    along(px: number, pz: number) {
      return (px - x) * dx + (pz - z) * dz
    },
    across(px: number, pz: number) {
      return (pz - z) * dx - (px - x) * dz
    },
    point(along: number, across = 0) {
      return { x: x + dx * along - dz * across, z: z + dz * along + dx * across }
    },
  }
}

export const runways = [
  strip('14R', '32L', -7672.4, -8900.3, -4652.1, -6618.4),
  strip('14L', '32R', -5775.4, -9217.6, -2751.4, -6938.8),
]
export type Runway = (typeof runways)[number]
export const directions = [
  ...runways,
  ...runways.map((r) => strip(r.reverseName, r.name, r.endX, r.endZ, r.x, r.z)),
]

export const halfWidth = 22.5
export const finalDistance = 1000
export const pavementLift = 0.22
export function runwayHeight(ground: Ground, x: number, z: number) {
  return ground(x, z) + pavementLift
}

// Keep the strips and short final free of street clutter, trees and buildings.
export function clearRunway(x: number, z: number, padding = 0) {
  if (x < -8800 - padding || x > -1600 + padding || z > -5500 + padding || z < -10200 - padding) return false
  for (const r of runways) {
    const d = r.along(x, z)
    if (
      d >= -finalDistance - padding &&
      d <= r.length + finalDistance + padding &&
      Math.abs(r.across(x, z)) < 48 + padding
    )
      return true
  }
  return false
}
