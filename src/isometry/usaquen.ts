import { Color } from 'three'
import { bench, church, lamppost } from '../usaquen.ts'
import { tau, tile, type Point, type Site } from '../site.ts'
import { along, type Street } from '../streets.ts'
import { layouts } from './district.ts'

type Plant = (u: number, v: number, height: number, bloom?: boolean) => void
type Walker = (u: number, v: number, lift?: number) => void
const ivory = 0xfff4ce,
  wood = 0x804732,
  iron = 0x314043
const canvas = [0xe45034, 0xffcb5c, 0x29978a, 0xfffae3, 0xe7773f, 0x4487ad]

function hip(s: Site, x: number, y: number, z: number, w: number, d: number, rise: number, color: number) {
  const a: Point = [x - w / 2, y, z + d / 2],
    b: Point = [x + w / 2, y, z + d / 2]
  const c: Point = [x + w / 2, y, z - d / 2],
    e: Point = [x - w / 2, y, z - d / 2]
  const length = Math.max(0, w - d * 0.8)
  const left: Point = [x - length / 2, y + rise, z],
    right: Point = [x + length / 2, y + rise, z]
  s.face(a, b, right, color, left)
  const end = new Color(color).multiplyScalar(0.65).getHex()
  s.face(b, c, right, end)
  s.face(c, e, left, color, right)
  s.face(e, a, left, end)
  s.box(x, y + rise - 0.08, z, length + 0.24, 0.16, 0.24, color)
}

function parish(s: Site, tree: Plant) {
  church(s)
  // Clay-tiled wings and two cloister gardens behind the church frontage.
  hip(s, -27, 11.4, -54.81, 29.8, 19, 2.35, tile)
  hip(s, 17.4, 7.28, -54.81, 26.4, 19, 2.15, tile)
  for (const side of [-1, 1]) {
    const x = side < 0 ? -27 : 17.4,
      w = side < 0 ? 29 : 25.75
    s.box(x, 0.2, -73, w - 7, 0.12, 16, 0x8ab858)
    s.box(x, 0.3, -73, w - 8, 0.04, 1.8, 0xe7c598)
    s.box(x, 0.25, -81, w, 5.1, 5, 0xffebc8)
    hip(s, x, 5.34, -81, w + 0.6, 5.8, 1.35, tile)
    const wall = x + side * (w / 2 - 2.5)
    s.box(wall, 0.24, -71.15, 5, 5.1, 14.7, 0xf4d7a4)
    for (const k of [-1, 1]) {
      s.box(wall + 1.36 * k, 5.88, -71.15, 3.15, 0.25, 15.45, tile, 0, -k * 0.46)
      tree(x + k * 6, -75, 6.8, k === side && side > 0)
    }
    for (let j = -2; j <= 2; j++) {
      s.box(x + j * 4, 0.25, -78.4, 2, 3.25, 0.25, wood)
      s.box(x + j * 4, 0.7, -78.2, 1.72, 2.55, 0.15, iron)
    }
    s.round(x, 0.28, -73, 2.1, 2.1, 0.47, ivory, 16)
    s.round(x, 0.74, -73, 1.82, 1.82, 0.07, 0x49abba, 16)
    s.round(x, 0.8, -73, 0.3, 0.57, 1.2, ivory)
  }
  // Narrow aisle beside the raised roof of the nave.
  s.box(-9.62, 10.26, -67.8, 6.05, 0.32, 32.2, tile, 0, 0.255)
}

function court(s: Site, walk: Walker) {
  const u = -5.5,
    v = 17,
    chalk = 0xfffae4
  s.box(u, 0.22, v, 35, 0.11, 18, 0xb66a52)
  s.box(u, 0.32, v, 29, 0.025, 15, 0x448988)
  const line = (x: number, z: number, w: number, d: number) => s.box(u + x, 0.36, v + z, w, 0.016, d, chalk)
  function circle(x: number) {
    for (let i = 0; i < 32; i++) {
      const a = (tau * i) / 32
      s.box(u + x + 1.83 * Math.sin(a), 0.36, v + 1.83 * Math.cos(a), 0.38, 0.016, 0.149, chalk, a)
    }
  }
  line(0, 0, 0.16, 14)
  circle(0)
  for (const k of [-1, 1]) {
    line(14 * k, 0, 0.17, 14)
    line(0, 7 * k, 28, 0.17)
    s.box(u + 11 * k, 0.345, v, 5.9, 0.012, 4.9, 0xdb824f)
    for (const side of [-1, 1]) line(k * 11, 2.45 * side, 6, 0.16)
    line(k * 8.1, 0, 0.17, 5)
    circle(8.1 * k)
    const x = u + k * 14.7
    s.box(x, 0.31, v, 0.2, 3.52, 0.22, iron)
    s.box(x - k * 0.84, 3.66, v, 1.78, 0.15, 0.18, iron)
    s.box(x - k * 1.85, 3.25, v, 0.14, 1.16, 1.95, ivory)
    s.round(x - k * 2.24, 3.02, v, 0.2, 0.33, 0.37, 0xf7d9ae, 8)
    s.round(x - k * 2.24, 3.39, v, 0.34, 0.34, 0.09, 0xdd4223)
  }
  for (const [x, z] of [
    [-13, 19],
    [-15, 17],
    [-9, 20],
    [-2, 14],
    [4, 17],
    [3, 19],
  ])
    walk(x, z, 0.37)
  s.oval(-13.42, 1.4, 18.85, 0.21, 0.21, 0.21, 0xf97619)
}

function playground(s: Site) {
  s.round(24, 0.36, -14, 6, 6, 0.12, 0x376381, 28)
  s.round(24, 0.48, -14, 5.65, 5.65, 0.035, 0x5c9eb1, 28)
  for (const x of [21.8, 26.2]) {
    for (const side of [-1, 1])
      for (const k of [-1, 1]) s.box(x + side * 0.89, 0.48, -14 + k * 0.89, 0.17, 3.15, 0.17, wood)
    s.box(x, 1.98, -14, 2.1, 0.2, 2.1, 0xeb8844)
    s.round(x, 3.5, -14, 1.98, 0, 1.28, 0xef4935, 4)
    s.box(x, 1.19, -12.22, 2.65, 0.15, 0.95, 0xffcb36, Math.PI / 2, 0.6)
  }
  s.box(24, 1.98, -14, 2.62, 0.19, 1.38, 0xffb636)
  for (const k of [-1, 1]) s.box(24, 2.85, -14 + k * 0.68, 2.62, 0.12, 0.12, iron)
}

function terrace(s: Site, u: number, v: number, color: number) {
  s.round(u, 0.12, v, 0.11, 0.07, 2.83, wood, 6)
  s.round(u, 2.7, v, 2.08, 0.07, 0.91, color, 8)
  s.round(u, 2.55, v, 2.08, 2.08, 0.15, ivory, 8)
  s.round(u, 0.87, v, 0.86, 0.86, 0.18, wood, 8)
  for (const k of [-1, 1]) {
    s.box(u, 0.45, v + 1.16 * k, 0.68, 0.17, 0.6, wood)
    s.box(u, 0.52, v + 1.43 * k, 0.68, 0.7, 0.1, wood)
    s.box(u, 0.1, v + 1.16 * k, 0.25, 0.39, 0.25, iron)
  }
}

// Flower and fruit carts at the paved corners of the square.
function cart(s: Site, x: number, z: number, color: number) {
  for (const side of [-1, 1]) {
    s.box(x + side * 1.09, 0.31, z, 0.095, 2.34, 0.095, wood)
    for (const k of [-1, 1]) s.oval(x + side * 0.85, 0.58, z + 0.64 * k, 0.33, 0.33, 0.09, iron)
  }
  s.box(x, 0.64, z, 2.48, 0.61, 1.31, wood)
  for (let i = -3; i <= 3; i++) {
    const tint = i % 2 ? color : ivory
    s.box(x + i * 0.44, 2.62, z, 0.44, 0.22, 2.12, tint)
    s.box(x + i * 0.44, 2.37, z + 1, 0.44, 0.34, 0.14, tint)
    for (let k = -1; k <= 1; k++)
      s.oval(
        x + i * 0.33,
        1.28,
        z + k * 0.37,
        0.2,
        0.26,
        0.21,
        k < 0 ? 0xed5222 : k === 0 ? 0xffc423 : 0x88ac35,
      )
  }
}

// Plaza axes and the east-side diagonal paths follow the 2025 IDECA orthophoto.
export function usaquenSquare(s: Site, tree: Plant, walk: Walker, random: () => number) {
  parish(s, tree)
  for (const u of [-54, -64, -101, -113]) {
    const v = 35 + (u + 38) * 0.048
    tree(u, v - 6.5, 7)
    tree(u + 2, v + 6, 6.5)
  }
  // Small hillside football pitch above the parking lot.
  s.box(-120, -0.2, -220, 33, 0.34, 21, ivory)
  s.box(-120, 0.13, -220, 32, 0.05, 20, 0x438758)
  s.box(-120, 0.18, -220, 0.22, 0.03, 20, ivory)
  for (const k of [-1, 1]) {
    s.box(-120 + 11 * k, 0.18, -220, 0.22, 0.03, 10, ivory)
    for (const j of [-1, 1]) s.box(-120 + 13.5 * k, 0.18, -220 + j * 5, 5, 0.03, 0.2, ivory)
  }
  tree(-32, -94, 10)
  tree(-38, -104, 7)
  tree(-18, -92, 8, true)
  s.box(0, -0.4, -1, 67, 0.65, 64, 0xd69872)
  for (const u of [-31, -10, -4, 31]) s.box(u, 0.25, -1, 0.33, 0.024, 63.7, ivory)
  for (const v of [-30, 3, 7, 29]) s.box(0, 0.25, v, 66.8, 0.024, 0.32, ivory)
  for (const [u, w] of [
    [-20, 18],
    [13, 32],
  ]) {
    s.box(u, 0.24, -14, w, 0.13, 29, 0xffdb9e)
    s.box(u, 0.36, -14, w - 0.55, 0.063, 28.45, 0x93bf55)
    for (const v of [-29.14, 1.19]) {
      for (const k of [-1, 1]) bench(s, u + 4 * k, v, -Math.sign(v))
      lamppost(s, u, v)
    }
    for (let j = 0; j < 20; j++) {
      const x = u - 6 + j * 0.62
      s.oval(x, 0.72, -0.29, 0.49, 0.4, 0.54, j % 2 ? 0x358348 : 0x58993a)
      s.oval(x - 0.06, 1.04, -0.27, 0.23, 0.2, 0.26, j % 3 ? 0xee5445 : 0xffc43c)
    }
  }
  for (const k of [-1, 1]) s.box(13, 0.42, -14, 40.5, k < 0 ? 0.03 : 0.04, 2.14, 0xe6bc89, k * 0.716)
  playground(s)
  court(s, walk)
  for (const [x, z, h] of [
    [-29, -26, 12],
    [-23, -26, 14],
    [-15, -22, 11],
    [-27, -15, 17],
    [-16, -9, 14],
    [-3, -18, 9],
    [7, -25, 10],
    [15, -25, 12],
    [25, -26, 9],
    [29, -18, 11],
    [25, -6, 12],
    [17, -3, 10],
    [2, -3, 7],
    [-28, 5, 10],
    [-30, 17, 8],
    [-23, 27, 7],
    [-10, 28, 6],
    [17, 25, 9],
    [23, 8, 14],
    [30, 17, 11],
    [31, 29, 9],
  ])
    tree(x, z, h, x === 7 || (x === 17 && z === 25) || x === -28)
  for (const x of [-29, -11, -3, 15, 29]) {
    lamppost(s, x, 6.6)
    lamppost(s, x, 28.2)
    bench(s, x + 1.8, 6.6, -1)
    bench(s, x + 1.8, 28.2, 1)
  }
  for (const x of [-11, -3]) for (const z of [-26, -10]) lamppost(s, x, z)
  for (let i = 0; i < 44; i++) {
    walk(random() * 62 - 31, [4.5, 27, -31][i % 3] + random() * 1.35)
    if (i % 3 === 0) walk(-8.8 + random() * 3.4, random() * 31 - 31)
  }
  cart(s, 14.5, 12, 0xd53931)
  cart(s, 23, 25, 0x288977)
  for (const [x, z] of [
    [14, 13],
    [16, 13],
    [23, 24],
    [25, 24],
    [26, 21],
    [28, 19],
    [20, 16],
    [23, -9],
    [27, -12],
    [24, -17],
  ])
    walk(x, z, 0.39)
  // Tall ceramic planters flank the portal and the parish wings.
  for (const u of [-36, -30, -19, -14, 6, 15, 24, 29]) {
    s.round(u, 0.14, -44.2, 0.5, 0.75, 1.09, 0xba5531, 8)
    s.oval(u, 1.84, -44.2, 1.08, 1.32, 1.04, 0x659746)
    walk(u + 0.9, -43.1, 0.15)
  }
  for (let i = 0; i < 6; i++) {
    terrace(s, -46.5 + i * 0.25, -25 + i * 5.1, i % 2 ? ivory : canvas[0])
    terrace(s, 42.8 + i * 0.43, -29 + i * 5.1, i % 2 ? canvas[2] : ivory)
  }
}

export function marketStreet(street: Street) {
  const { x, z } = along(street, street.length / 2)
  return street.name === 'Carrera 6A' && layouts.usaquen.local(x, z).u < -38
}

// Leave the intersections clear and a walking aisle between the two rows.
export function craftMarket(s: Site, street: Street, walk: Walker, random: () => number) {
  function plot(t: number, offset: number) {
    const { x, z } = along(street, t, offset)
    return layouts.usaquen.local(x, z)
  }
  for (let t = 9, i = 0; t < street.length - 7; t += 4.15, i++) {
    // A break in the stalls every five bays, with woven pennants
    // strung above the aisle between the two outer posts.
    if (i % 6 === 4) {
      const { u, v } = plot(t, 0)
      for (const k of [-1, 1]) {
        s.box(u, 0.15, v + k * 3.7, 0.11, 4.65, 0.11, wood)
        s.box(u, 4.51, v + k * 1.85, 3.78, 0.055, 0.05, iron, (-k * Math.PI) / 2, 0.14)
        walk(u, v + k * 1.85, 0.16)
      }
      for (let j = -5; j <= 5; j++) {
        const z = v + 0.63 * j,
          y = 4.28 + 0.09 * Math.abs(j)
        const a: Point = [u, y, z - 0.3],
          b: Point = [u, y, z + 0.3],
          c: Point = [u, y - 0.75, z]
        const tint = canvas[(j + 5) % canvas.length]
        s.face(a, b, c, tint)
        s.face(b, a, c, tint)
      }
      continue
    }
    for (const k of [-1, 1]) {
      const { u, v } = plot(t, 2.74 * k)
      const color = canvas[Math.floor(random() * canvas.length)]
      hip(s, u, 2.75, v, 3.75, 2.96, 1.24, color)
      s.box(u, 2.45, v, 3.75, 0.32, 2.96, color)
      s.box(u, 2.38, v, 3.76, 0.09, 2.98, ivory)
      for (const a of [-1, 1])
        for (const b of [-1, 1]) s.box(u + a * 1.65, 0.13, v + b * 1.28, 0.095, 2.48, 0.095, wood)
      s.box(u, 0.14, v + k * 0.76, 3.14, 0.91, 0.83, wood)
      for (let i = -2; i <= 2; i++)
        s.box(
          u + i * 0.55,
          1.05,
          v + k * 0.76,
          0.48,
          0.14 + random() * 0.42,
          0.72,
          canvas[Math.floor(random() * canvas.length)],
        )
      walk(u, v - 0.41 * k, 0.16)
      const shopper = plot(t + random() * 2 - 1, k * random())
      walk(shopper.u, shopper.v, 0.16)
    }
  }
}
