import { parque93 } from './park93.ts'
import { usaquen } from './usaquen.ts'
import { unicentro, lourdes } from './north.ts'
import { virgilio, salitre, dorado } from './west.ts'
import { northPoint, templo, simon, arena } from './citySites.ts'
import type * as THREE from 'three'
import {
  Site,
  type Point,
  tau,
  wall,
  tile,
  stone,
  dark,
  gold,
  red,
  trees,
  spire,
  cross,
  gable,
  arch,
} from './site.ts'

function monserrate(s: Site) {
  // Tiered retaining walls sit below the local summit so the platform can
  // intersect the hillside even when the approach drops steeply away.
  s.box(0, -17, 0, 94, 18, 116, 0x8f806a)
  s.box(0, 1, 0, 95, 0.5, 117, 0xb5a78d)
  s.box(0, 1.5, -15, 65, 4, 78, 0xc5ac8c)
  s.box(0, 5.5, -15, 66, 0.6, 79, stone)
  for (let i = 0; i < 12; i++) s.box(0, 1.5, 24.5 + i * 1.35, 28, (12 - i) * 0.38, 1.38, i % 2 ? stone : wall)
  for (const side of [-1, 1]) {
    s.box(side * 23, 1.5, 39, 15, 0.6, 24, 0x709043)
    for (let i = 0; i < 10; i++) {
      trees(s, side * (36 + (i % 2) * 4), 1.5, -49 + i * 11, 7 + (i % 4) * 2)
    }
    for (const z of [29, 43]) trees(s, side * 23, 2, z, 8)
    s.box(side * 11.5, 6, -13, 7, 9.5, 44, wall)
    gable(s, side * 11.5, 15.5, -13, 8, 45, 1.6)
    for (let i = 0; i < 6; i++) {
      s.box(side * 15, 9, 4 - 7 * i, 0.42, 5.2, 2.4, dark)
      s.box(side * 15, 6, 7.5 - 7 * i, 1.25, 9.5, 1.1, stone)
    }
    arch(s, side * 10, 6, 9, 3.2, 6.3)
  }
  s.box(0, 6, -14, 17, 14, 46, wall)
  gable(s, 0, 20, -14, 18, 47, 4.6)
  s.round(0, 6, -36, 8.5, 8.5, 13, wall)
  s.round(0, 19, -36, 9, 0, 5, tile)
  // Projecting single bell tower, arched portals and octagonal lantern.
  s.box(0, 6, 10, 11, 18, 7, wall)
  for (const side of [-1, 1]) s.box(side * 4.9, 6, 13.6, 1.3, 18, 1.3, stone)
  arch(s, 0, 6, 13.6, 6.2, 9, 0xb19374)
  arch(s, 0, 6, 14, 5, 8.2, 0x553b31)
  s.oval(0, 19, 13.6, 2.2, 2.2, 0.4, dark)
  s.box(0, 23.6, 10, 12, 1, 9, stone)
  s.box(0, 24.6, 10, 8, 8.4, 7.7, wall)
  arch(s, 0, 25.3, 13.9, 3.7, 6.7)
  for (const side of [-1, 1]) s.box(side * 4, 25.4, 10, 0.4, 5.6, 3.5, dark)
  s.box(0, 33, 10, 9.4, 0.9, 9, stone)
  s.round(0, 33.9, 10, 4.8, 1.2, 4.2, 0xe8e0c8, 8)
  cross(s, 0, 38, 10, 4.7)
  spire(s, -25, 6, -40, 58)
  spire(s, -19, 6, -46, 39)
  spire(s, 24, 6, -33, 46)
  for (const x of [-24, 24]) {
    s.box(x, 6, -12, 10, 5, 22, wall)
    gable(s, x, 11, -12, 11, 23, 3)
  }
}

// The main prism sits diagonally on its block. Four chamfered corners
// meet the seven exposed concrete piers along each broad face.
function colpatria(s: Site) {
  const glass = 0x273744,
    concrete = 0xe4e2d9,
    edge = 0x46545c
  const angle = 0.6,
    c = Math.cos(angle),
    sn = Math.sin(angle)
  const point = (x: number, y: number, z: number): Point => [1 + c * x + sn * z, y, 3 + c * z - sn * x]
  function prism(w: number, cut: number, y: number, h: number, paint: number) {
    const a = w - cut
    const ring = [
      [-a, -w],
      [a, -w],
      [w, -a],
      [w, a],
      [a, w],
      [-a, w],
      [-w, a],
      [-w, -a],
    ]
    for (let j = 0; j < 8; j++) {
      const [x, z] = ring[j],
        [u, v] = ring[(j + 1) % 8]
      s.face(point(x, y, z), point(x, y + h, z), point(u, y + h, v), paint, point(u, y, v))
      s.face(point(0, y + h, 0), point(u, y + h, v), point(x, y + h, z), paint)
    }
  }
  s.box(0, -0.15, 5, 54, 1, 76, stone)
  s.box(-2, 0.85, 30, 40, 28, 18, glass)
  for (let j = 1; j <= 8; j++) s.box(-2, j * 3.47, 30, 40.4, 0.72, 18.4, concrete)
  s.box(-2, 28.85, 30, 40.2, 0.6, 18.2, concrete)
  s.box(-5, 29.45, 32, 18, 3, 6, edge)
  prism(12.5, 3.1, 0.85, 190, glass)
  for (let j = 1; j <= 49; j++) prism(12.61, 3.15, 3.88 * j, 0.58, 0x1b252d)
  for (let j = 0; j < 4; j++) {
    const yaw = angle + (j * Math.PI) / 2
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw)
    for (let i = -3; i <= 3; i++) {
      const x = 1 + dx * 12.8 + dz * i * 3,
        z = 3 + dz * 12.8 - dx * i * 3
      s.box(x, 0.8, z, i === -3 || i === 3 ? 1.36 : 1.04, 190.8, 1.26, concrete, yaw)
      s.box(x + dx * 0.67, 1, z + dz * 0.67, 0.16, 189, 0.12, 0xc5c4be, yaw)
    }
    for (const side of [-1, 1]) trees(s, dx * 19 + side * dz * 9, 0.85, 3 + dz * 19 - side * dx * 9, 5)
  }
  // Observation terrace, safety rails and the blue and yellow rooftop pad.
  prism(13.45, 3.7, 190.8, 0.52, concrete)
  prism(10.8, 1.65, 191.32, 4.1, 0xb4b9b7)
  prism(11.1, 1.7, 195.42, 0.25, concrete)
  for (const side of [-1, 1])
    for (const t of [191.7, 192.12, 192.55]) {
      const [x, y, z] = point(0, t, side * 13.1)
      s.box(x, y, z, 18.7, 0.08, 0.09, wall, angle)
      const [u, v, w] = point(side * 13.1, t, 0)
      s.box(u, v, w, 0.09, 0.08, 18.7, wall, angle)
    }
  s.round(1, 195.67, 3, 9.7, 9.7, 0.11, 0xffcf32, 56)
  s.round(1, 195.78, 3, 9.19, 9.19, 0.09, 0x3babc9, 56)
  for (const side of [-1, 1])
    s.box(1 + c * side * 1.6, 195.87, 3 - sn * side * 1.6, 0.76, 0.11, 5.8, wall, angle)
  s.box(1, 195.87, 3, 3.1, 0.11, 0.73, wall, angle)
}

function bacata(s: Site) {
  // Horizontal extents and terrace breaks from the two sets of cadastral
  // roof sections. The narrow high end of the southern tower faces east.
  const silver = 0xb7c7c9,
    mullion = 0x254355
  s.box(-15, -0.4, -5, 79, 1.2, 75, stone)
  s.box(-15, 0.8, -5, 69, 14.7, 68, 0x45657a)
  for (let j = 1; j <= 5; j++) s.box(-15, j * 3, -5, 69.5, 0.56, 68.5, 0x93a6af)
  s.box(-15, 15.5, -5, 69.3, 0.36, 68.3, 0x6b8651)
  function wing(
    left: number,
    right: number,
    back: number,
    front: number,
    levels: number,
    top: number,
    glass: number,
  ) {
    const w = right - left,
      d = front - back,
      x = (left + right) / 2,
      z = (back + front) / 2
    s.box(x, 15.8, z, w, top - 16.65, d, glass)
    for (let i = 5; i < levels; i++) {
      const y = 15.8 + ((top - 16.65) * (i - 5)) / (levels - 5)
      for (const side of [-1, 1]) s.box(x, y, z + side * d * 0.5, w + 0.06, 0.39, 0.28, mullion)
    }
    for (let i = 0; i <= Math.round(w / 2.5); i++) {
      const u = left + (i * w) / Math.round(w / 2.5)
      for (const side of [-1, 1]) s.box(u, 15.8, z + side * (d * 0.5 + 0.06), 0.145, top - 16, 0.22, silver)
    }
    for (const side of [-1, 1]) {
      s.box(x + side * (w * 0.5 - 0.18), 15.8, z, 0.47, top - 16, d + 0.42, silver)
      s.box(x + side * w * 0.5, 16, z, 0.53, top - 17, d - 0.64, glass)
    }
    s.box(x, top - 0.85, z, w + 0.5, 0.7, d + 0.55, silver)
    s.box(x, top - 0.15, z, w - 0.52, 0.15, d - 0.62, 0x687d71)
    for (const side of [-1, 1]) {
      s.box(x, top - 0.05, z + side * (d * 0.5 - 0.23), w, 0.21, 0.17, wall)
      s.box(x + side * (w * 0.5 - 0.2), top - 0.05, z, 0.17, 0.21, d, wall)
    }
    if (w > 7 && top < 150)
      for (let i = -1; i <= 1; i++) s.oval(x + i * 1.65, top + 0.5, z + 3, 0.9, 0.62, 0.9, 0x497142)
  }
  wing(-43, -36, -40, -17, 17, 52, 0x526e77)
  wing(-36, -19, -40, -18, 24, 73, 0x344e67)
  wing(-19, -10, -40, -18, 38, 115, 0x5e879a)
  wing(-10, 7, -40, -18, 55, 166.8, 0x54798e)
  wing(-10, 11, -18, -9, 46, 140, 0x365466)
  wing(-43, -26, 7, 27, 14, 45, 0x466476)
  wing(-26, -17, 7, 27, 23, 74, 0x527689)
  wing(-17, -11, 7, 27, 32, 103, 0x446377)
  wing(-11, -5, 7, 27, 41, 132, 0x567986)
  wing(-5, 1, 7, 27, 50, 161, 0x3a596c)
  wing(1, 10, 7, 27, 58, 187, 0x537987)
  wing(10, 15, 7, 27, 67, 215.8, 0x385163)
}

function bolivar(s: Site) {
  // The cathedral occupies one side of a broad stone square.
  const ochre = 0xd3995b,
    paving = 0xc5b6a4
  s.box(0, 0, 0, 160, 0.5, 200, paving)
  for (let i = -5; i <= 5; i++) s.box(i * 14, 0.5, 39, 0.8, 0.04, 120, stone)
  for (let i = -1; i <= 7; i++) s.box(0, 0.54, i * 13, 152, 0.04, 0.8, stone)
  for (let i = 0; i < 6; i++) s.box(0, 0.5, -16 - i, 149, (i + 1) * 0.42, 1.04, 0xe3d2b6)
  s.box(0, 0.5, -60, 149, 2.6, 77, stone)
  s.box(-7, 3, -61, 48, 16, 66, wall)
  gable(s, -7, 19, -61, 49, 67, 7)
  s.round(-7, 20, -68, 11, 11, 8, ochre)
  s.round(-7, 28, -68, 12, 9, 6, tile)
  s.round(-7, 34, -68, 9, 2, 5, tile)
  cross(s, -7, 39, -68, 4.8)
  s.box(-7, 3, -28, 49, 19, 7, ochre)
  gable(s, -7, 22, -28, 33, 7, 7)
  s.box(-7, 17.1, -24, 50, 1.3, 2.2, wall)
  for (const offset of [-12, 0, 12]) {
    arch(s, offset - 7, 3, -24.5, 6, offset === 0 ? 11 : 9)
    for (const side of [-1, 1]) s.round(offset - 7 + side * 4, 3, -24, 0.85, 0.78, 14, wall, 8)
  }
  s.oval(-7, 21, -24.4, 2, 2, 0.35, dark)
  cross(s, -7, 29, -28, 5)
  for (const x of [-28, 14]) {
    s.box(x, 3, -28, 10, 18, 11, ochre)
    for (const tier of [21, 31]) {
      s.box(x, tier, -28, 9, 10, 9, ochre)
      s.box(x, tier, -28, 11.5, 1.4, 11.5, wall)
      arch(s, x, tier + 2, -23.4, 4.5, 6.8)
      for (const sign of [-1, 1]) {
        s.box(x + sign * 4.5, tier + 2, -28, 0.4, 5.8, 4, dark)
        s.box(x + sign * 4.2, tier + 1, -23.5, 1.2, 9, 1.2, wall)
      }
    }
    s.box(x, 41, -28, 11, 1.3, 11, wall)
    s.round(x, 42.3, -28, 5.5, 3.9, 3.8, 0x8a9993)
    s.round(x, 46.1, -28, 3.9, 0.9, 3.3, 0x8a9993)
    cross(s, x, 49.4, -28, 4.6)
  }
  for (const [x, width] of [
    [-54, 37],
    [45, 55],
  ]) {
    s.box(x, 3, -52, width, 10, 54, wall)
    gable(s, x, 13, -52, width + 1, 55, 4)
    for (let i = 4; i < width; i += 6) arch(s, x - width / 2 + i, 3, -25, 3, 7)
  }
  // Bronze figure and raised plinth at the heart of the plaza.
  s.box(0, 0.5, 40, 13, 1.2, 13, stone)
  s.box(0, 1.7, 40, 7, 1.2, 7, dark)
  s.box(0, 2.9, 40, 4, 5, 4, stone)
  s.round(0, 7.9, 40, 1.5, 0.9, 4.1, dark)
  s.oval(0, 12.5, 40, 0.65, 0.9, 0.68, dark)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 5; i++) trees(s, sign * 74, 0.5, i * 23, 7 + (i % 2))
  }
}

function guadalupe(s: Site) {
  s.box(0, -11, 0, 56, 13, 66, 0x998c78)
  s.box(0, 2, 0, 56, 0.8, 66, stone)
  s.box(0, 2.8, -6, 18, 7.2, 34, wall)
  gable(s, 0, 10, -6, 19, 35, 3)
  arch(s, 0, 2.8, 11.1, 4, 6)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) trees(s, side * 21, 2.8, -24 + i * 12, 7 + (i % 3))
    s.box(side * 12, 2.8, 6, 6, 8.2, 10, wall)
    gable(s, side * 12, 11, 6, 7, 11, 2.4)
    arch(s, side * 12, 4.4, 11.1, 2.4, 4)
  }
  s.round(0, 10, 3, 6.6, 6.6, 5.6, stone)
  s.round(0, 15.6, 3, 7.2, 4, 2.1, wall)
  const marble = 0xfffbed
  s.round(0, 17.7, 3, 4.6, 2.1, 10.9, marble)
  s.oval(0, 28.4, 3, 2.85, 3.5, 2.1, marble)
  s.oval(0, 32.8, 3, 2.15, 3.1, 2.2, marble)
  s.oval(0, 32.7, 4.6, 1.43, 2.05, 1.2, 0xe0cdb2)
  for (const sign of [-1, 1]) {
    s.box(sign * 4.4, 26.1, 3, 7.6, 3.4, 3.1, marble, 0, -sign * 0.39)
    s.oval(sign * 8.4, 26.2, 3.5, 1.65, 0.9, 1, marble)
  }
}

// Sweep a section around the arena, in order from the infield outwards
// then down the street façade. Bend the stadium towards a rounded rectangle.
function stands(s: Site, rows: [number, number, number, number][], bend: number) {
  function point(index: number, [width, depth, height]: number[]): Point {
    const a = (index * tau) / 64
    const x = Math.sin(a),
      z = Math.cos(a)
    return [width * x * (1 + bend * z * z), height, depth * z * (1 + bend * x * x)]
  }
  for (let i = 0; i < 64; i++) {
    for (let j = 1; j < rows.length; j++) {
      const start = rows[j - 1],
        end = rows[j]
      const color = i % 4 === 0 && end[2] > start[2] ? stone : end[3]
      s.face(point(i, start), point(i, end), point(i + 1, end), color, point(i + 1, start))
    }
  }
}

function stadium(s: Site) {
  s.box(0, 0, 0, 178, 0.5, 226, 0xaca99f)
  s.box(0, 0.5, 0, 104, 0.35, 137, 0x478242)
  for (let i = -4; i <= 4; i++) s.box(0, 0.85, i * 12, 68, 0.08, 6, 0x629e4a)
  for (const side of [-1, 1]) {
    s.box(side * 34, 0.94, 0, 0.42, 0.08, 105, wall)
    s.box(0, 0.94, side * 52.5, 68, 0.08, 0.42, wall)
    for (const depth of [5.5, 16.5]) {
      const halfW = depth + 3.66
      for (const x of [-halfW, halfW]) s.box(x, 0.94, side * (52.5 - depth / 2), 0.4, 0.08, depth, wall)
      s.box(0, 0.94, side * (52.5 - depth), halfW * 2, 0.08, 0.4, wall)
    }
    s.box(0, 1, side * 53.5, 7.32, 2.44, 1.8, wall)
  }
  s.box(0, 0.94, 0, 68, 0.08, 0.42, wall)
  for (let i = 0; i < 28; i++) {
    const a = (i * tau) / 28
    s.box(9.15 * Math.sin(a), 0.94, 9.15 * Math.cos(a), 2.18, 0.08, 0.42, wall, a)
  }
  stands(
    s,
    [
      [49, 66, 0.8, dark],
      [49, 66, 2, dark],
      [54, 73, 6, 0x3266a1],
      [61, 82, 11, red],
      [65, 87, 11, wall],
      [65, 87, 14, dark],
      [70, 93, 17, 0x386eb4],
      [74, 98, 20, red],
      [79, 103, 24, gold],
      [81, 105, 24, wall],
      [81, 105, 17, 0xa2acac],
      [81, 105, 14, dark],
      [81, 105, 8, stone],
      [81, 105, 0, 0x5c676b],
    ],
    0.26,
  )
  for (const side of [-1, 1]) {
    s.box(side * 74, 28, 0, 22, 2, 107, 0xe9e8dc)
    for (let i = -5; i <= 5; i++) {
      s.box(side * 81, 0.5, i * 10, 2, 28, 2, stone)
      s.box(side * 74, 30, i * 10, 22, 0.75, 1.3, 0x9eacb3)
    }
    for (const sign of [-1, 1]) {
      const x = side * 65,
        z = sign * 77
      s.round(x, 0.5, z, 1.3, 0.8, 44, 0x8e9291, 8)
      const yaw = Math.atan2(x, z)
      s.box(x, 42, z, 17, 6, 1.8, dark, yaw)
      s.box(x * 0.99, 42.6, z * 0.99, 16, 4.8, 1, wall, yaw)
    }
  }
}

function plazaToros(s: Site) {
  const brick = 0xb45239
  s.round(0, 0, 0, 53.6, 53.6, 0.45, stone, 64)
  s.round(0, 0.45, 0, 27, 27, 0.5, 0xeabd72, 64)
  stands(
    s,
    [
      [26, 26, 0.9, red],
      [26, 26, 2.8, 0xb73024],
      [28, 28, 2.8, wall],
      [35, 35, 7.5, 0xad8c75],
      [37, 37, 7.5, red],
      [37, 37, 8.6, red],
      [44, 44, 14.5, 0xc8aca0],
      [48, 48, 14.5, stone],
      [48, 48, 16.5, brick],
      [50, 50, 16.5, tile],
      [50, 50, 0.45, brick],
    ],
    0,
  )
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48,
      x = Math.sin(a),
      z = Math.cos(a)
    s.box(x * 50, 0.5, z * 50, 4, 6.7, 0.5, 0x663832, a)
    s.box(x * 50, 9, z * 50, 3.5, 4.7, 0.5, 0x663832, a)
    s.oval(x * 50, 13.5, z * 50, 1.7, 1.6, 1.7, 0x663832)
    if (i % 4 === 0) {
      s.box(x * 49, 0.4, z * 49, 5, 20, 6, brick, a)
      s.box(x * 49, 19.4, z * 49, 6, 1.3, 7, stone, a)
      s.round(x * 49, 20.7, z * 49, 4.1, 0.5, 4, tile, 4)
    }
  }
}

const landmarks = {
  monserrate,
  colpatria,
  bacata,
  bolivar,
  stadium,
  guadalupe,
  plazaToros,
  usaquen,
  unicentro,
  lourdes,
  virgilio,
  salitre,
  dorado,
  northPoint,
  templo,
  parque93,
  simon,
  arena,
}

export type LandmarkId = keyof typeof landmarks
export function createLandmark(id: LandmarkId): THREE.Group {
  const site = new Site()
  landmarks[id](site)
  const group = site.build()
  group.name = id
  return group
}
