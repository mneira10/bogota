import { planeTree } from './parkTrees.ts'
import { bench, lamppost } from './usaquen.ts'
import { shoreline } from './geography.ts'
import { ShapeUtils, Vector2 } from 'three'
import { type Site, type Point, tau, stone, dark, gold, trees, wall } from './site.ts'

// Blue curtain wall towers climb in height along Carrera Séptima.
export function northPoint(s: Site) {
  s.box(0, -4, 0, 101, 5, 228, 0xaba59a)
  s.box(7, 1, 0, 70, 10, 216, 0x536571)
  for (const y of [3, 6, 9]) s.box(7, y, 0, 71, 1.1, 217, 0xc6c9c7)
  const towers = [
    [-8, -84, 29, 31, 78, 0x528ca2],
    [-8, -35, 29, 31, 78, 0x528ca2],
    [-6, 10, 36, 32, 126, 0x407d98],
    [21, -14, 26, 44, 150, 0x69adbe],
    [0, 78, 40, 34, 184, 0x366680],
  ]
  for (const [x, z, w, d, h, glass] of towers) {
    s.box(x, 10, z, w, h - 12, d, glass)
    for (let y = 14; y < h - 5; y += 4.2) s.box(x, y, z, w + 0.48, 0.8, d + 0.48, 0x9cc6d3)
    for (const side of [-1, 1]) {
      s.box(x + side * w * 0.45, 10, z, w * 0.1, h - 10, d + 1.1, wall)
      s.box(x, 10, z + side * d * 0.45, w + 1, h - 10, d * 0.085, 0xe3e7e5)
      s.box(x + side * w * 0.5, 10, z, 1.2, h - 10, d * 0.15, 0xa2b8bd)
    }
    s.box(x, h - 3, z, w + 1, 2, d + 1, wall)
    s.box(x, h - 1, z, w * 0.65, 3, d * 0.6, dark)
    s.box(x - 4, h + 2, z, 9, 2, 9, 0xc6c8bf)
  }
  s.box(-31, 1, 35, 19, 5, 45, 0x3f8496)
  s.box(-31, 6, 35, 22, 1, 48, wall)
  for (let j = 0; j < 14; j++) trees(s, -45, 1, -99 + j * 15, 10 + (j % 3) * 2)
}

export function templo(s: Site) {
  const marble = 0xfff8e7,
    windows = 0x7198a4
  s.box(0, -1, 0, 128, 1.6, 158, 0x75a556)
  s.box(0, 0.6, 0, 66, 0.4, 120, stone)
  for (const sign of [-1, 1]) {
    s.box(sign * 42, 0.6, 0, 5, 0.3, 145, 0xe2d3b4)
    for (let j = 0; j < 10; j++) {
      trees(s, sign * 52, 0, -63 + j * 14, 11 + (j % 3) * 2)
      s.oval(sign * 35, 1, -63 + j * 14, 2.1, 2.7, 2.1, 0x3d764f)
    }
  }
  // Terraced white granite nave and fluted ribs.
  s.box(0, 1, -7, 50, 3, 84, marble)
  s.box(0, 4, -8, 42, 17, 74, marble)
  s.box(0, 21, -8, 43, 1.8, 75, 0xe8dcd0)
  s.box(0, 22.8, -8, 34, 4, 63, marble)
  s.box(0, 26.8, -8, 24, 3, 51, marble)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      s.box(side * 21, 6, -38 + j * 7.5, 0.6, 13, 3.5, windows)
      s.box(side * 21, 4, -36 + j * 7.5, 2, 17, 0.65, wall)
    }
    s.box(side * 14, 5, 29, 7, 14, 1, windows)
    s.box(side * 14, 4, 30, 1, 16, 2, wall)
  }
  for (let i = 0; i < 8; i++) s.box(0, 1, 35 + i * 1.2, 24, (8 - i) * 0.4, 1.3, wall)
  s.box(0, 3, 26, 19, 28, 16, marble)
  s.box(0, 5, 34, 9, 12, 0.8, windows)
  s.box(0, 4, 35, 6, 6, 1, gold)
  s.box(0, 31, 26, 14, 6, 13, marble)
  s.box(0, 37, 26, 10, 12, 10, windows)
  for (const i of [-1, 1]) for (const j of [-1, 1]) s.box(i * 5, 36, 26 + j * 5, 2, 14, 2, marble)
  s.box(0, 49, 26, 12, 2, 12, wall)
  s.round(0, 51, 26, 7, 0.65, 21, marble, 8)
  s.round(0, 72, 26, 1.3, 0.8, 4, gold)
  s.oval(0, 76.7, 26, 0.8, 0.8, 0.8, gold)
  s.box(0, 75.6, 28, 0.6, 0.6, 3, gold)
  s.round(0, 0.9, 54, 8, 8, 1, marble, 20)
  s.round(0, 1.9, 54, 7, 7, 0.2, 0x5bc3c1, 20)
  s.round(0, 2, 54, 1, 0.5, 3, wall)
}

function palm(s: Site, x: number, z: number, h: number) {
  s.round(x, 0.36, z, 0.29, 0.14, h, 0x927457, 9)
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
        k = t + 0.1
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

export function parque93(s: Site) {
  // The western plaza opens onto a long lawn. The eastern end has a
  // narrower palm garden, fountain terrace, and a blue play court.
  s.box(0, -1, 0, 170, 1.25, 78, 0xaf8673)
  s.box(0, 0.245, 0, 157, 0.084, 68, 0x64804b)
  for (const side of [-1, 1]) {
    s.box(0, 0.31, side * 10.7, 148, 0.078, 2.75, 0xc8b8a2)
    s.box(0, 0.32, side * 30, 157, 0.083, 3.1, 0xc4b4a3)
    s.box(side * 59, 0.305, 0, 3.2, 0.081, 62, 0xd4c2a8)
    for (let i = 0; i < 13; i++) {
      const x = -70 + i * 11.5 + Math.sin(6 * i + side) * 2
      planeTree(
        s,
        x,
        side * (18 + Math.sin(i * 1.76 + side) * 4),
        12.1 + 3.7 * Math.cos(i * 2.6 + side),
        0.32,
      )
      if (i % 2 === 0) {
        planeTree(s, x + 4.2, side * 26, 13 + 3.2 * Math.sin(i + side), 0.32)
        lamppost(s, x, side * 12.5)
      }
      if (i % 3 !== 0) bench(s, x, side * 12.54, side)
    }
    for (const x of [-74, 75])
      planeTree(s, x, side * 7, x === -74 && side === 1 ? 22.85 : 15 + 1.7 * side, 0.34)
  }
  s.box(-3, 0.312, 0, 3, 0.102, 60, 0xd8cab2)
  s.box(-52, 0.322, 0, 15, 0.117, 21, 0xbba995)
  s.box(43, 0.325, 0, 18, 0.1, 20, 0xcfb699)
  for (let i = 0; i < 6; i++) palm(s, 10 + (i % 3) * 7, i < 3 ? -4 : 4, 6.5 + 2.3 * Math.cos(i * 2.76))
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * 5.2
    s.round(43, 0.41, z, 2.48, 2.48, 0.36, 0x998d7a, 24)
    s.round(43, 0.765, z, 2.17, 2.17, 0.048, 0x4a888b, 24)
    s.round(43, 0.81, z, 0.09, 0.03, 0.87, 0xc5e5ea, 8)
  }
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
  for (const x of [-65, -47, 48]) {
    const z = x === 48 ? -15 : 17
    s.round(x, 0.3, z, 0.055, 0.055, 2.39, 0x453328)
    s.round(x, 2.65, z, 2.26, 0.1, 0.62, x === -47 ? 0x295c58 : 0xe9d8ae, 12)
    s.round(x, 0.97, z, 0.89, 0.89, 0.086, 0x9a6037, 16)
    for (const k of [-1, 1]) {
      s.box(x + 1.28 * k, 0.35, z, 0.12, 0.42, 0.12, dark)
      s.box(x + 1.28 * k, 0.77, z, 0.48, 0.072, 0.52, 0xb98c6a)
      s.box(x + 1.51 * k, 0.79, z, 0.055, 0.44, 0.52, 0xac7040)
    }
  }
}

export function arena(s: Site) {
  s.round(0, -2, 0, 79, 79, 2.5, stone, 48)
  s.round(0, 0.5, 0, 53, 55, 10, 0x314d69, 48)
  s.round(0, 10.5, 0, 57, 61, 19, 0x367499, 48)
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48,
      x = Math.sin(a),
      z = Math.cos(a)
    s.box(54 * x, 1, 54 * z, 1.8, 10, 3, 0xa2bcc3, a)
    // Triangular blue facets wrap the circular concourse.
    const lower: Point = [57.5 * x, 10.5, 57.5 * z]
    const b = a + tau / 96,
      c = a + tau / 48
    s.face(
      lower,
      [57.5 * Math.sin(c), 10.5, 57.5 * Math.cos(c)],
      [62 * Math.sin(b), 30, 62 * Math.cos(b)],
      i % 2 ? 0x6ed0dc : 0x89b4d0,
    )
    if (i % 4 === 0) trees(s, x * 71, 0, z * 71, 11)
  }
  s.round(0, 29.5, 0, 62, 60, 2, 0xe4eff0, 48)
  s.round(0, 31.5, 0, 60, 37, 7, 0x9caeb8, 48)
  s.round(0, 38.5, 0, 37, 12, 3, 0xd5dfde, 48)
  s.round(0, 41.5, 0, 12, 12, 0.8, 0x4d687a, 24)
  s.box(0, 8, 56, 32, 1.3, 14, wall)
}

export function simon(s: Site) {
  const outline = shoreline.map(([x, z]) => new Vector2(x, z))
  // ShapeUtils produces counterclockwise triangles in XY, reversed in XZ.
  const top = (i: number): Point => [outline[i].x, 1.1, outline[i].y]
  for (const [a, b, c] of ShapeUtils.triangulateShape(outline, [])) s.face(top(c), top(b), top(a), 0x36a6ad)
  for (const [i, p] of outline.entries()) {
    const next = outline[(i + 1) % outline.length]
    const delta = next.clone().sub(p)
    const angle = -Math.atan2(delta.y, delta.x)
    s.box(p.x + delta.x / 2, 0, p.y + delta.y / 2, delta.length() + 2, 1.2, 12, 0x7fc5af, angle)
    s.box(p.x + delta.x / 2, 0, p.y + delta.y / 2, delta.length() + 3, 1.4, 6, 0xe2cb97, angle)
    for (let n = 0; n < 3; n++) {
      const f = (n + 0.5) / 3
      const x = p.x + delta.x * f + Math.sin(angle) * 14
      const z = p.y + delta.y * f + Math.cos(angle) * 14
      s.oval(x, 7, z, 8, 7 + ((i + n) % 6), 8, (i + n) % 2 ? 0x5d8e39 : 0x38764b)
    }
  }
  // The lakeside templete, steps and a light canopy on slender columns.
  for (let i = 0; i < 5; i++) s.round(56, i * 0.7, -339, 32 - i * 2, 32 - i * 2, 0.7, stone, 24)
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12
    s.round(56 + 20 * Math.cos(a), 3.5, -339 + 20 * Math.sin(a), 1, 1, 11, wall, 6)
  }
  s.round(56, 14, -339, 27, 4, 11, wall, 12)
  s.round(56, 25, -339, 2, 1, 8, gold)
  s.box(56, 30, -339, 6, 1, 1, gold)
  // Boat jetty, rowing boats and the outdoor events stage.
  s.box(-172, 1.2, 8, 9, 1.4, 45, 0xa27353)
  s.box(-172, 1.2, 30, 38, 1.4, 8, 0xa27353)
  for (let j = 0; j < 6; j++) {
    s.oval(-140 + j * 19, 1.2, 70 + (j % 2) * 16, 4, 1.5, 8, [0xe35c37, gold, wall][j % 3])
    s.oval(-140 + j * 19, 2.5, 70 + (j % 2) * 16, 2.6, 0.3, 4, dark)
  }
  s.round(227, 0, -53, 122, 122, 0.5, 0xcdbf9e, 40)
  s.box(282, 0, -53, 43, 7, 94, dark)
  for (const z of [-92, -14]) s.box(276, 7, z, 9, 30, 10, 0x3b4751)
  s.box(279, 32, -53, 52, 3, 101, 0x8497a5)
  s.box(287, 7, -53, 4, 24, 63, 0x317a92)
}
