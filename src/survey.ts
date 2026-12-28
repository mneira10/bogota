import * as THREE from 'three'
import { drape, type StripPoint } from './drape.ts'
import type { Ground } from './geography.ts'

export const slotCount = 4
export type Cell = { id: string; x: number; z: number; size: number; revision?: string }
// Each polygon is an exterior ring and optional holes, in local centimetres.
type Polygon = number[][]
export type Layers = [Polygon[], Polygon[], Polygon[], Polygon[], Polygon[]]
const lifts = [0.115, 0.235, 0.25, 0.129, 0.129]

export function surveyGeometry(cell: Cell, layers: Layers, ground: Ground) {
  if (layers.length !== lifts.length || !layers[0].length) throw Error('Incomplete street survey')
  const positions: number[] = [],
    lanes: number[] = [],
    junction: number[] = [],
    indices: number[] = []
  const point = (p: THREE.Vector2, lift: number): StripPoint => ({
    x: p.x,
    z: p.y,
    lift,
    across: 0,
    along: 0,
    margin: 0,
  })
  function emit(points: StripPoint[], kind: number) {
    const first = positions.length / 3
    for (const { x, z, lift } of points) {
      const i = positions.length / 3
      positions.push(x, ground(x, z) + lift, z)
      lanes.push(0, 0, 0, kind)
      junction.push(4, -1)
      if (i >= first + 2) indices.push(first, i - 1, i)
    }
  }
  function ring(values: number[]) {
    if (values.length < 6 || values.length % 2) throw Error('Invalid survey ring')
    const points: THREE.Vector2[] = []
    for (let i = 0; i < values.length; i += 2) {
      points.push(new THREE.Vector2(cell.x + values[i] / 100, cell.z + values[i + 1] / 100))
    }
    return points
  }
  layers.forEach((polygons, layer) => {
    const lift = lifts[layer]
    for (const poly of polygons) {
      const rings = poly.map(ring)
      const faces = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))
      const points = rings.flat().map((p) => point(p, lift))
      // Split on the same triangles as the terrain, even on the steep east side.
      for (const face of faces)
        drape(
          face.map((i) => points[i]),
          (part) => emit(part, layer + 3),
        )
      if (layer !== 1 && layer !== 2) continue
      for (const r of rings) {
        let a = r[r.length - 1]
        for (const b of r) {
          // The crop boundary is not a real curb.
          if (!(
            (a.x === b.x && Math.abs(a.x - cell.x) === cell.size / 2) ||
            (a.y === b.y && Math.abs(a.y - cell.z) === cell.size / 2)
          )) {
            drape([point(a, -0.02), point(b, -0.02), point(b, lift), point(a, lift)], (part) => emit(part, 8))
          }
          a = b
        }
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('lane', new THREE.Float32BufferAttribute(lanes, 4))
  g.setAttribute('junction', new THREE.Float32BufferAttribute(junction, 2))
  g.setIndex(indices)
  g.computeBoundingSphere()
  return g
}

// The survey is only queried for the player. Ring parity keeps courtyards
// and traffic islands open, including holes inside multi-block road faces.
export function surfaceAt(cell: Cell, layers: Layers, x: number, z: number) {
  const u = (x - cell.x) * 100,
    v = (z - cell.z) * 100
  if (Math.max(Math.abs(u), Math.abs(v)) > cell.size * 50) return undefined
  for (let layer = 0; layer < 3; layer++) {
    for (const poly of layers[layer]) {
      let inside = false
      for (const r of poly) {
        for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
          if (
            r[i + 1] > v !== r[j + 1] > v &&
            u < r[i] + ((r[j] - r[i]) * (v - r[i + 1])) / (r[j + 1] - r[i + 1])
          )
            inside = !inside
        }
      }
      if (inside) return layer
    }
  }
  return -1
}

// Pairs of signed centre offset and paved half-width in centimetres. The
// sample spacing is uniform within each original routing segment.
export type Profiles = Record<number, number[]>
export function lanePosition(samples: number[], t: number, side: number) {
  const n = samples.length / 2 - 1
  const u = Math.min(1, Math.max(0, t)) * n
  const i = Math.min(n - 1, Math.floor(u)) * 2
  const v = u - i / 2
  const mid = (samples[i] * (1 - v) + samples[i + 2] * v) / 100
  const half = (samples[i + 1] * (1 - v) + samples[i + 3] * v) / 100
  return mid + side * Math.min(half * 0.5, half - 1.1)
}
