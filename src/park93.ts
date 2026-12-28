import * as THREE from 'three'
import { planeTree } from './parkTrees.ts'
import { bench, lamppost } from './usaquen.ts'
import { type Site, type Point, dark } from './site.ts'
import type { Ground, Site as Location } from './geography.ts'
import { drape, type StripPoint } from './drape.ts'

function palm(s: Site, x: number, z: number, h: number) {
  s.round(x, 0.22, z, 0.26, 0.14, h, 0x927457, 9)
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4 + x,
      u = Math.cos(a),
      v = Math.sin(a)
    const length = 3.25 + 0.48 * Math.sin(i + z)
    const point = (t: number, side: number): Point => {
      const w = Math.sin(t * Math.PI) * 0.38 * side
      return [
        x + u * t * length - v * w,
        h + 0.32 + t * ((i % 3) + 2.7) - 4 * t * t - 0.25 * Math.abs(side),
        z + v * t * length + u * w,
      ]
    }
    for (let j = 0; j < 9; j++) {
      const t = j / 9,
        k = t + 1 / 9
      for (const side of [-1, 1]) {
        const a = point(t, 0),
          b = point(k, 0),
          c = point(k, side),
          d = point(t, side)
        const tint = i % 2 ? 0x658139 : 0x416b32
        s.face(a, b, c, tint, d)
        s.face(d, c, b, 0x3f602d, a)
      }
    }
  }
}

function playCourt(s: Site) {
  // Timber climbing frames, a rope ladder, monkey bars and a pair of slides.
  s.round(63, 0.33, 0, 10.8, 10.8, 0.105, 0x679aaf, 36)
  for (const z of [-3.5, 3.5]) {
    s.round(62, 0.427, z, 3.12, 3.12, 0.04, 0xa6c7c7, 24)
    for (const dx of [-1.15, 1.15])
      for (const dz of [-1, 1]) s.round(63 + dx, 0.44, z + dz, 0.102, 0.102, 3.1, 0x815034, 8)
    s.box(63, 2.26, z, 2.49, 0.16, 2.2, 0xaf7b43)
    for (let i = 0; i < 7; i++) s.box(64.25, 0.64 + i * 0.29, z, 0.12, 0.086, 1.75, 0xc09145)
    s.box(60.27, 1.34, z, 4.02, 0.16, 1.18, 0xd5a04e, 0, 0.51)
    for (const k of [-1, 1]) s.box(60.27, 1.44, z + k * 0.6, 4.02, 0.21, 0.085, 0xac5841, 0, 0.51)
    s.round(63, 3.52, z, 2.03, 0.15, 0.86, 0x317878, 4)
  }
  for (let i = 0; i < 8; i++) s.box(63, 3.17, -2.5 + i * 0.71, 1.6, 0.065, 0.064, 0xa95b37)
}

// Park coordinates run along Calle 93A, with positive z towards the shops.
// The 2025 aerial locates the clearings, crowns and paving. Heights and
// individual trunks are interpretations, particularly under the canopy.
const groves: Point[] = [
  [-81, -27, 16],
  [-71, -23, 18],
  [-56, -26, 12],
  [-48, -17, 17],
  [-35, -24, 14],
  [-28, -17, 20],
  [-19, -27, 15],
  [-13, -16, 17],
  [9, -23, 18],
  [21, -17, 15],
  [29, -26, 17],
  [39, -18, 13],
  [51, -25, 19],
  [60, -17, 17],
  [68, -27, 15],
  [78, -19, 14],
  [-81, 24, 18],
  [-72, 16, 19],
  [-61, 26, 13],
  [-51, 18, 15],
  [-42, 24, 19],
  [-32, 17, 14],
  [-23, 26, 15],
  [-14, 17, 18],
  [-6, 25, 16],
  [12, 20, 16],
  [20, 26, 13],
  [30, 17, 16],
  [37, 23, 20],
  [49, 18, 13],
  [57, 26, 16],
  [68, 18, 15],
  [78, 24, 20],
  [-79, -9, 15],
  [-70, -4, 18],
  [-74, 6, 22.85],
  [-63, -14, 16],
  [78, 7, 16],
  [80, -7, 15],
]
const avenue: Point[] = [
  [-77, 38, 13],
  [-64, 38, 15],
  [-48, 37.7, 13],
  [-35, 37.6, 12],
  [-21, 37.5, 17],
  [-10, 37.4, 14],
  [8, 37.3, 15],
  [24, 37.2, 13],
  [42, 37.1, 14],
  [57, 37, 16],
  [75, 36.9, 13],
  [-68, -37, 12],
  [-51, -37, 17],
  [-31, -37, 16],
  [-18, -37, 13],
  [-6, -37, 17],
  [15, -37, 16],
  [32, -37, 13],
  [44, -37, 15],
  [61, -37, 16],
  [74, -37, 14],
]
const palms: Point[] = [
  [12, -4, 9],
  [19, -4, 7.4],
  [26, -4, 8],
  [12, 4, 7],
  [19, 4, 9.8],
  [26, 4, 7.8],
]
const beds = [
  [-51, -7.1],
  [-51, 7.1],
  [-30, -13.35],
  [-8, 12.5],
  [12, -12.5],
  [30, 12.5],
  [45, -12.5],
  [47, 12.5],
  [63, 12.5],
  [-70, 30],
  [21, 30],
  [70, -30],
]
const seats = [-64, -41, -19, -5, 18, 39, 56, 71]
const lights = [-70, -47, -24, -1, 22, 45, 68]
const signs = [-73, -6, 52]

// Use the same footprints for the taxi and walkers. A broad tree crown or
// the canopy of a kiosk must never move the camera onto its roof.
export const parkFootings = [
  ...[...groves, ...avenue, ...palms].map(([x, z, h]) => [x, z, h * 0.025, h * 0.025]),
  ...signs.map((x) => [x, 38.9, 0.075, 0.075]),
  ...beds.map(([x, z]) => [x, z, 3.2, 0.72]),
  ...[-1, 1].flatMap((k) => [
    ...seats.map((x) => [x, k * 12.15, 1.1, 0.33]),
    ...lights.map((x) => [x, k * 11.98, 0.18, 0.18]),
  ]),
  [43, 0, 2.4, 7.55],
  [63, 0, 1.3, 4.6],
  [63, 36.3, 1.75, 1.18],
  [-58, 4.8, 2, 1.1],
  [-58, -4.8, 2, 1.1],
]

function border(s: Site, x: number, z: number) {
  s.box(x, 0.24, z, 6.8, 0.26, 1.65, 0x908776)
  s.box(x, 0.49, z, 6.53, 0.03, 1.42, 0x594536)
  for (let i = 0; i < 17; i++) {
    const u = x - 3 + i * 0.375
    for (let j = -1; j <= 1; j++) {
      const v = z + 0.425 * j
      const size = 0.62 + 0.15 * Math.sin(x * 7 + i * 2 + j)
      const angle = i * 1.76 + j * 2.42
      for (const a of [angle, angle + 1.57]) s.sprays.push(u, 0.45 + size * 0.35, v, size, a, 0.28, 0xf9f6de)
    }
  }
}

// Speed discs along Calle 93A face approaching traffic. Give the rear
// a plain steel back and keep the numerals in the same batched mesh.
function speedLimit(s: Site, x: number, z: number) {
  s.round(x, 0.18, z, 0.039, 0.034, 2.74, 0xadaea7, 8)
  const center = 2.68
  function disk(d: number, r: number, color: number, reverse = false) {
    const point = (i: number): Point => [
      x + d,
      center + r * Math.sin((i * Math.PI) / 16),
      z + r * Math.cos((i * Math.PI) / 16),
    ]
    for (let i = 0; i < 32; i++)
      s.face([x + d, center, z], point(reverse ? i + 1 : i), point(reverse ? i : i + 1), color)
  }
  disk(0.055, 0.36, 0xa7a89f, true)
  disk(-0.055, 0.36, 0xc82922)
  disk(-0.063, 0.296, 0xfff9e9)
  // Top, upper/lower right, upper/lower left, middle and bottom bars.
  for (const [digit, offset] of [
    ['1100111', -0.105],
    ['1111101', 0.105],
  ] as const) {
    for (let j = 0; j < 7; j++) {
      if (digit[j] === '0') continue
      const flat = j === 0 || j === 5 || j === 6
      const dy = [0.137, 0.07, -0.07, 0.07, -0.07, 0, -0.137][j]
      const dz = flat ? 0 : j <= 2 ? 0.07 : -0.07
      s.box(
        x - 0.071,
        center + dy - (flat ? 0.019 : 0.072),
        z + offset + dz,
        0.009,
        flat ? 0.038 : 0.144,
        flat ? 0.177 : 0.039,
        0x25292c,
      )
    }
  }
}

export function parque93(s: Site, tree = planeTree) {
  // Keep the long sightline through the main lawn and the cross path at
  // its eastern end. Broad walks shade both sides of the block.
  s.box(0, -0.45, 0, 173, 0.66, 80, 0xbfae94)
  s.box(0, 0.2, 0, 155, 0.063, 64, 0x64804b)
  for (const k of [-1, 1]) {
    s.box(0, 0.259, k * 9.7, 155, 0.067, 2.7, 0xd8cbb2)
    s.box(0, 0.249, k * 32.1, 156, 0.057, 2.25, 0xc2b69d)
    s.box(k * 60, 0.255, 0, 3.2, 0.057, 65, 0xc5b59c)
    s.box(0, 0.201, k * 39.85, 173, 0.056, 0.29, 0x938b7f)
    for (const x of lights) lamppost(s, x, k * 11.98)
    for (const x of seats) bench(s, x, k * 12.15, k)
  }
  s.box(2, 0.252, 0, 3.25, 0.087, 65, 0xcabda4)
  s.box(-52, 0.248, 0, 16, 0.106, 20, 0xc6b597)
  s.box(45, 0.244, 0, 19, 0.105, 20, 0xd1bb9c)
  for (const x of signs) speedLimit(s, x, 38.9)
  for (const [x, z, h] of groves) tree(s, x, z, h, 0.26)
  for (const [x, z, h] of avenue) {
    s.box(x, 0.19, z, 3.25, 0.035, 2.25, 0x544636)
    tree(s, x, z, h, 0.24)
  }
  for (const [x, z, h] of palms) palm(s, x, z, h)
  for (const [x, z] of beds) border(s, x, z)
  for (let i = -1; i <= 1; i++) {
    const z = i * 5.2
    s.round(43, 0.33, z, 2.48, 2.48, 0.36, 0x998d7a, 24)
    s.round(43, 0.69, z, 2.17, 2.17, 0.048, 0x4a888b, 24)
    for (let j = 0; j < 7; j++) {
      const r = j === 0 ? 0 : 1.29
      s.round(
        43 + r * Math.sin(j * 1.047),
        0.735,
        z + r * Math.cos(j * 1.047),
        0.07,
        0.025,
        r ? 0.47 : 1.12,
        0xc5e5ea,
        6,
      )
    }
  }
  playCourt(s)
  // Book kiosk by the eastern crossing, facing the sidewalk.
  s.box(63, 0.19, 36.3, 3.5, 2.45, 2.34, 0x345a6a)
  s.box(63, 2.64, 36.3, 4.34, 0.2, 3.48, 0x445054)
  s.box(63, 2.82, 36.3, 4.28, 0.11, 3.41, 0xc0c2b5)
  for (const k of [-1, 1]) {
    s.box(63, 1.07, 36.3 + k * 1.18, 3.04, 1.23, 0.09, 0x243137)
    for (let j = 0; j < 3; j++) {
      s.box(63, 1.08 + j * 0.4, 36.3 + k * 1.27, 3.08, 0.045, 0.25, 0xe2cfa7)
      for (let i = 0; i < 12; i++)
        s.box(
          61.64 + i * 0.247,
          1.12 + j * 0.4,
          36.3 + k * 1.27,
          0.205,
          0.28,
          0.085,
          [0xa55d4a, 0x7b9daa, 0xdebf6a, 0xeee6c7, 0x936c5f][(i * 7 + j) % 5],
        )
    }
    const z = 4.8 * k
    s.round(-58, 0.34, z, 0.055, 0.055, 2.39, 0x453328)
    s.round(-58, 2.65, z, 2.26, 0.1, 0.62, k < 0 ? 0x295c58 : 0xe9d8ae, 16)
    s.round(-58, 0.97, z, 0.89, 0.89, 0.086, 0x9a6037, 16)
    for (const d of [-1, 1]) {
      s.box(-58 + 1.28 * d, 0.35, z, 0.12, 0.42, 0.12, dark)
      s.box(-58 + 1.28 * d, 0.77, z, 0.48, 0.072, 0.52, 0xb98c6a)
      s.box(-58 + 1.51 * d, 0.79, z, 0.055, 0.44, 0.52, 0xac7040)
    }
  }
}

// Split paving at the exact world-space terrain triangles, preserving each
// layer's lift. A single plane between the four corners would sink or float.
export function fitPark(site: Location, g: THREE.BufferGeometry, sprays: number[], ground: Ground) {
  const c = Math.cos(site.rotation),
    s = Math.sin(site.rotation)
  const base = ground(site.x, site.z)
  const liftAt = (x: number, z: number) => ground(site.x + c * x + s * z, site.z - s * x + c * z) - base
  const p = g.attributes.position,
    color = g.attributes.color
  const vertices: number[] = [],
    heights: number[] = [],
    colors: number[] = []
  function add(x: number, y: number, z: number, i: number) {
    vertices.push(x, y + liftAt(x, z), z)
    heights.push(y)
    colors.push(color.getX(i), color.getY(i), color.getZ(i))
  }
  for (let i = 0; i < p.count; i += 3) {
    const long = (a: number, b: number) =>
      Math.abs(p.getX(a) - p.getX(b)) + Math.abs(p.getZ(a) - p.getZ(b)) > 1.5
    if (p.getY(i) > 0.6 || !(long(i, i + 1) || long(i + 1, i + 2) || long(i, i + 2))) {
      for (let j = i; j < i + 3; j++) add(p.getX(j), p.getY(j), p.getZ(j), j)
      continue
    }
    const point = (j: number): StripPoint => {
      const u = p.getX(j),
        v = p.getZ(j)
      return {
        x: site.x + c * u + s * v,
        z: site.z - s * u + c * v,
        along: u,
        across: v,
        lift: p.getY(j),
        margin: 0,
      }
    }
    const push = (v: StripPoint) => add(v.along, v.lift, v.across, i)
    drape([point(i), point(i + 1), point(i + 2)], (ring) => {
      for (let j = 2; j < ring.length; j++) {
        push(ring[0])
        push(ring[j - 1])
        push(ring[j])
      }
    })
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setAttribute('aboveGround', new THREE.Float32BufferAttribute(heights, 1))
  g.deleteAttribute('normal')
  g.computeVertexNormals()
  g.computeBoundingSphere()
  for (let i = 0; i < sprays.length; i += 7) sprays[i + 1] += liftAt(sprays[i], sprays[i + 2])
}
