import { clamp } from './flight.ts'
import { footprintOf, sites } from './geography.ts'

const cell = 56
const key = (i: number, j: number) => i * 1024 + j
export type Street = {
  id: number
  x: number
  z: number
  dx: number
  dz: number
  length: number
  half: number
  name: string
  oneWay: boolean
  bus: boolean
}

export function project(street: Street, x: number, z: number) {
  return clamp((x - street.x) * street.dx + (z - street.z) * street.dz, 0, street.length)
}
export function along(s: Street, d: number, offset = 0) {
  return { x: s.x + s.dx * d - s.dz * offset, z: s.z + s.dz * d + s.dx * offset }
}
export function distanceTo(s: Street, x: number, z: number) {
  const t = project(s, x, z)
  const dx = x - s.x - t * s.dx,
    dz = z - s.z - t * s.dz
  return Math.sqrt(dx * dx + dz * dz)
}

export class Streets {
  private grid = new Map<number, Street[]>()
  edges: Street[] = []

  constructor(data: ArrayBuffer, exclude: (x: number, z: number, pad: number) => boolean = () => false) {
    const header = new DataView(data)
    const count = header.getUint32(0, true)
    const names = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, count))) as string[]
    const positions = new Int16Array(data, 4 + count)
    const lots = sites.map(footprintOf)
    for (let i = 0; i < positions.length; i += 6) {
      const x = positions[i] * 0.5,
        z = positions[i + 1] * 0.5,
        u = positions[i + 2] * 0.5,
        v = positions[i + 3] * 0.5
      const length = Math.hypot(u - x, v - z)
      if (!length) continue
      const midX = (x + u) * 0.5,
        midZ = (z + v) * 0.5
      if (exclude(midX, midZ, 8)) continue
      // Don't cut through hand-modelled squares or the airport concourse.
      if (
        lots.some((l) => {
          if (
            Math.abs(midX - l.site.x) > l.radius + length / 2 ||
            Math.abs(midZ - l.site.z) > l.radius + length / 2
          )
            return false
          const count = Math.ceil(length / 6)
          for (let j = 0; j <= count; j++) {
            if (l.distance(x + ((u - x) * j) / count, z + ((v - z) * j) / count) < -6) return true
          }
          return false
        })
      )
        continue
      const flags = positions[i + 5] >> 8
      const street: Street = {
        id: i / 6,
        x,
        z,
        dx: (u - x) / length,
        dz: (v - z) / length,
        length,
        half: (positions[i + 5] & 255) * 0.5,
        oneWay: !!(flags & 1),
        bus: !!(flags & 2),
        name: names[positions[i + 4]],
      }
      this.edges.push(street)
      for (let a = Math.floor(Math.min(x, u) / cell); a <= Math.floor(Math.max(x, u) / cell); a++) {
        for (let b = Math.floor(Math.min(z, v) / cell); b <= Math.floor(Math.max(z, v) / cell); b++) {
          const k = key(a, b)
          let bucket = this.grid.get(k)
          if (!bucket) this.grid.set(k, (bucket = []))
          bucket.push(street)
        }
      }
    }
  }

  clearance(x: number, z: number, except?: Street) {
    // Nine local buckets suffice for the building/road setback tests.
    const a = Math.floor(x / cell),
      b = Math.floor(z / cell)
    let best = Infinity
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const list = this.grid.get(key(i, j))
        if (list)
          for (const s of list) {
            if (s === except) continue
            // Contiguous fragments of the current lane share paint at their seam.
            if (except && Math.abs(s.dx * except.dx + s.dz * except.dz) > 0.94 && s.name === except.name)
              continue
            best = Math.min(best, distanceTo(s, x, z) - s.half)
          }
      }
    return best
  }

  nearby(x: number, z: number, r: number) {
    const found = new Set<Street>()
    for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) {
      for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) {
        const list = this.grid.get(key(i, j))
        if (list) for (const s of list) if (!found.has(s) && distanceTo(s, x, z) <= r) found.add(s)
      }
    }
    return found
  }

  nearest(x: number, z: number, range = 38) {
    let best = Infinity,
      street: Street | undefined
    for (const s of this.nearby(x, z, range)) {
      const distance = distanceTo(s, x, z)
      if (distance < best) {
        best = distance
        street = s
      }
    }
    return street
  }

  // Merge the many OSM way fragments into a continuous journey at run time.
  continuation(s: Street, dir: number) {
    const end = along(s, dir === 1 ? s.length : 0)
    let score = -0.65,
      next: Street | undefined,
      sign = 1
    for (const road of this.nearby(end.x, end.z, 1)) {
      if (road === s || s.bus !== road.bus) continue
      const d = project(road, end.x, end.z)
      const direction = d < 0.1 ? 1 : -1
      if (direction === -1 && (road.oneWay || d < road.length - 0.1)) continue
      const straight = (s.dx * road.dx + s.dz * road.dz) * dir * direction
      const quality = straight + (s.name && road.name === s.name ? 0.12 : 0)
      if (quality > score) {
        score = quality
        next = road
        sign = direction
      }
    }
    return next ? { road: next, dir: sign } : null
  }
}
