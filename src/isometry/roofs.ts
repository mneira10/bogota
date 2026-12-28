import type { bakeBlock } from '../blocks.ts'
import { layouts, type Layout } from './district.ts'

type Piece = (
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  tint: number,
  yaw?: number,
  roll?: number,
) => void

// Put rooftop equipment on the actual roof triangles. The incircle can't
// cross a courtyard, an adjacent lower roof or an irregular parcel edge.
export function rooftops(layout: Layout, baked: ReturnType<typeof bakeBlock>, box: Piece, shrub: Piece) {
  const { local, park } = layout
  const { vertices, slabs, indices } = baked
  const c = Math.cos(park.rotation),
    s = Math.sin(park.rotation)
  const stone = 0xffebcc,
    metal = 0x556674
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      d = indices[i + 2] * 3
    const j = indices[i] * 4
    if (slabs[j + 3] !== -1) continue
    const distance = (p: number, q: number) =>
      Math.hypot(vertices[p] - vertices[q], vertices[p + 2] - vertices[q + 2])
    const ab = distance(a, b),
      ad = distance(a, d),
      bd = distance(b, d),
      perimeter = ab + ad + bd
    const semi = perimeter * 0.5
    const r = Math.sqrt(((semi - ab) * (semi - ad) * (semi - bd)) / semi)
    if (!(r > 3.1)) continue
    const center = (k: number) =>
      (vertices[a + k] * bd + vertices[b + k] * ad + vertices[d + k] * ab) / perimeter
    const x = center(0),
      z = center(2),
      y = vertices[a + 1]
    // Keep both custom landmark roofs clear.
    const { u, v } = local(x, z)
    if (layout.id === 'parque93') {
      if (Math.hypot(u, v + 70) < 15 || (Math.abs(u + 25) < 16 && Math.abs(v - 78) < 19)) continue
    } else if (slabs[j + 1] < 20) continue
    const seed = Math.abs(Math.sin(x * 13.1 + z * 19.4))
    if (seed < 0.18 && r < 5) continue
    function part(u: number, v: number, h: number, w: number, l: number, t: number, color: number) {
      box(x + c * u + s * v, y + h, z - s * u + c * v, w, t, l, color, park.rotation)
    }
    if (seed < 0.36 && r > 4) {
      // A row of planter boxes on a roof terrace.
      part(0, 0, 0.1, 6, 4, 0.2, 0xbb8461)
      for (const side of [-1, 1]) {
        part(0, side * 1.52, 0.47, 6, 0.9, 0.55, 0xa1563b)
        for (let k = -2; k <= 2; k++) {
          const v = side * 1.52,
            u = k * 1.1
          shrub(x + c * u + s * v, y + 0.96, z - s * u + c * v, 0.82, 0.7, 0.72, k % 2 ? 0x668e42 : 0x8da94b)
        }
      }
    } else if (seed < 0.65) {
      part(0, 0, 0.56, 4.4, 3, 1.12, 0x938276)
      part(0, 0, 1.16, 4.7, 3.3, 0.18, stone)
      for (let k = -2; k <= 2; k++) {
        part(k * 0.79, 0, 1.31, 0.7, 2.6, 0.14, metal)
        part(k * 0.79, 0, 1.39, 0.7, 0.09, 0.07, 0x90aab5)
      }
    } else {
      // Paired roof condensers with a plinth, fan wells and connecting pipe.
      const count = r > 5 ? 4 : 2
      part(0, 0, 0.13, count * 2.1, 2.45, 0.26, metal)
      for (let k = 0; k < count; k++) {
        const u = (k - (count - 1) / 2) * 2.1
        part(u, 0, 0.65, 1.93, 2.12, 1, 0xd3cbbb)
        part(u, 0, 1.16, 1.41, 1.44, 0.09, metal)
        part(u, 0, 1.23, 0.41, 0.41, 0.09, 0x90a7ad)
        for (const v of [-1.07, 1.07]) part(u, v, 0.69, 1.35, 0.06, 0.45, 0x857974)
      }
      part(0, -1.48, 0.34, count * 2.16, 0.29, 0.31, 0xe5d6bd)
    }
  }
}

// The two parallel rows of rooftop screens, central service bay and
// stepped crown follow Salvio's distinctive roof plan in the 2025 ortho.
export function salvioRoof(top: number, box: Piece) {
  const { park, world } = layouts.parque93
  const part = (u: number, v: number, y: number, w: number, d: number, h: number, color: number) => {
    const { x, z } = world(u, v)
    box(x, top + y, z, w, h, d, color, park.rotation)
  }
  part(-25, 78, 0.32, 28, 34, 0.61, 0x797e79)
  part(-25, 78, 0.72, 18, 26, 0.4, 0xc8bb9f)
  for (const k of [-1, 1]) {
    for (let i = -8; i <= 8; i++) part(-25 + k * 11.6, 78 + i * 1.89, 1, 4, 1.68, 0.3, 0x537385)
    for (let i = -4; i <= 4; i++) part(-25 + i * 1.98, 78 + k * 14.57, 1, 1.75, 3.45, 0.32, 0x476273)
    part(-25 + k * 13.95, 78, 1, 0.42, 34, 1.46, 0xf7e7c7)
    part(-25, 78 + k * 16.95, 1, 28, 0.42, 1.46, 0xf7e7c7)
  }
  part(-26, 78, 1.94, 9, 18, 2.2, 0x9e9083)
  part(-26, 78, 3.12, 9.6, 18.5, 0.29, 0xebe6d8)
  for (let i = 0; i < 6; i++) {
    part(-18.7, 70 + i * 3, 1.6, 2.5, 2.6, 1.7, 0xeeebd9)
    part(-18.7, 70 + i * 3, 2.5, 1.8, 1.9, 0.18, 0x575d5e)
  }
}
